import React, { useMemo, useState } from 'react';
import { Eye, Layers, MapPin, Shield, Skull, X } from 'lucide-react';
import type { WorldState } from '../sim/types';
import {
  ALL_MISSION_TYPES,
  buildFactionEcologySnapshot,
  compareObjectiveVsKnowledge,
  syncExpeditionBudgets,
} from '../sim/factionEcology';
import { SPECIES_BIOLOGY } from '../sim/multifaction';
import { NPC_ACTION_CARDS } from '../sim/actionCards';
import { auditCardLibrary, summarizeEntityCoverage } from '../sim/boosterCards';
import { BASE_SPECIES_MATRIX, SPECIES_LABEL_RU } from '../sim/speciesHostility';
import { summarizeBiomes } from '../sim/worldEcology';
import { getPhysicalEconomySummary, inspectHubPhysicalEconomy } from '../sim/physicalEconomy';
import {
  inspectSettlementEconomy,
  issueAbstractRulerOrder,
  type AbstractRulerOrderGoal,
} from '../sim/settlementEconomy';
import {
  inspectSurvivalAndCombat,
  runCombatBalanceBenchmark,
  type CombatMatchupStats,
} from '../sim/survivalAndCombat';
import { inspectWorldAutonomy } from '../sim/worldAutonomyRework';
import {
  applySupercalibrationToWorld,
  exportSupercalibrationJson,
  runPopulationSupercalibration,
  SUPERCAL_SPECIES,
  type PopulationRunReport,
  type SupercalibrationResult,
} from '../sim/populationSupercalibration';
import type { SpeciesId } from '../sim/types';

interface EcologyInspectorModalProps {
  world: WorldState;
  onClose: () => void;
  onWorldMutated?: () => void;
}

type InspectorTab = 'supercal' | 'autonomy' | 'survival' | 'settlement' | 'physical' | 'ecology' | 'biomes' | 'expeditions' | 'knowledge' | 'cards' | 'entities' | 'audit' | 'hostility';

export const EcologyInspectorModal: React.FC<EcologyInspectorModalProps> = ({ world, onClose, onWorldMutated }) => {
  const [tab, setTab] = useState<InspectorTab>('survival');
  const [knowledgeActorId, setKnowledgeActorId] = useState<string>('player');
  const [selectedHubId, setSelectedHubId] = useState<string>(world.hubs[0]?.id ?? '');
  const [auditFilter, setAuditFilter] = useState<'all' | 'booster' | 'legacy' | 'issues'>('all');
  const [combatBench, setCombatBench] = useState<CombatMatchupStats[] | null>(null);
  const [supercalResult, setSupercalResult] = useState<SupercalibrationResult | null>(null);
  const [supercalView, setSupercalView] = useState<'100' | '1000'>('100');
  const [supercalNotice, setSupercalNotice] = useState<string>('');

  const autonomySnap = useMemo(() => inspectWorldAutonomy(world), [world, world.tick]);
  const survivalSnap = useMemo(() => inspectSurvivalAndCombat(world), [world, world.tick]);
  const settleInspect = useMemo(
    () => inspectSettlementEconomy(world, selectedHubId || (world.hubs[0]?.id ?? '')),
    [world, world.tick, selectedHubId],
  );
  const physSummary = useMemo(() => getPhysicalEconomySummary(world), [world, world.tick]);
  const hubInspect = useMemo(
    () => inspectHubPhysicalEconomy(world, selectedHubId || (world.hubs[0]?.id ?? '')),
    [world, world.tick, selectedHubId],
  );
  const ecology = useMemo(() => buildFactionEcologySnapshot(world), [world, world.tick]);
  const budgets = useMemo(() => syncExpeditionBudgets(world), [world, world.tick]);
  const biomeSummary = useMemo(() => summarizeBiomes(world), [world, world.tick]);
  const entityCoverage = useMemo(() => summarizeEntityCoverage(world, NPC_ACTION_CARDS), [world, world.tick]);
  const cardAudit = useMemo(() => auditCardLibrary(world, NPC_ACTION_CARDS), [world, world.tick]);
  const filteredAudit = useMemo(() => {
    if (auditFilter === 'booster') return cardAudit.filter((r) => Boolean(r.boosterCode));
    if (auditFilter === 'legacy') return cardAudit.filter((r) => !r.boosterCode);
    if (auditFilter === 'issues') return cardAudit.filter((r) => r.validation !== 'valid');
    return cardAudit;
  }, [cardAudit, auditFilter]);
  const knowledgeCompare = useMemo(
    () => compareObjectiveVsKnowledge(world, knowledgeActorId),
    [world, world.tick, knowledgeActorId],
  );

  const actorOptions = useMemo(() => {
    const opts: Array<{ id: string; label: string }> = [{ id: 'player', label: 'Игрок (карта)' }];
    for (const f of world.factions) {
      opts.push({ id: f.id, label: `Фракция: ${f.name}` });
    }
    for (const s of world.subjects.filter((x) => x.alive && x.knowledge).slice(0, 12)) {
      opts.push({ id: s.id, label: `NPC: ${s.name}` });
    }
    return opts;
  }, [world.factions, world.subjects]);

  const cardStats = world.cardStats;
  const factionPct =
    cardStats && cardStats.totalSelections > 0
      ? Math.round((cardStats.factionSpecificSelections / cardStats.totalSelections) * 100)
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 10, 9, 0.78)' }}
    >
      <div
        className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-lg overflow-hidden shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-obsidian, #161815)',
          border: '1px solid var(--border-stone, #444035)',
          color: 'var(--ink-primary, #ede4d0)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-3"
          style={{ borderBottom: '1px solid var(--border-stone, #444035)' }}
        >
          <div className="flex items-center gap-2.5">
            <Skull className="w-4 h-4 text-[#d98a36]" />
            <h2 className="font-display text-base tracking-wide">
              Инспекторы экологии, экспедиций, знаний и карточек
            </h2>
            <span className="text-[11px] font-mono-num" style={{ color: 'var(--ink-muted, #9a907e)' }}>
              тик {world.tick}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
            aria-label="Закрыть"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div
          className="flex items-center gap-1 px-5 py-2 text-xs"
          style={{ borderBottom: '1px solid var(--border-stone, #444035)', backgroundColor: 'rgba(10,12,10,0.45)' }}
        >
          {(
            [
              ['supercal', 'Суперкалибровка', Shield],
              ['autonomy', 'Заражение и автономия', Skull],
              ['survival', 'Выживание и баланс', Shield],
              ['settlement', 'Экономика поселений', Shield],
              ['physical', 'Физическая экономика', MapPin],
              ['ecology', 'Экология фракций', Shield],
              ['biomes', 'Биомы и ресурсы', MapPin],
              ['expeditions', 'Экспедиции', MapPin],
              ['knowledge', 'Знания и туман', Eye],
              ['cards', 'Карточки и резонанс', Layers],
              ['hostility', 'Вражда видов', Skull],
              ['entities', `Сущности (${entityCoverage.length})`, Shield],
              ['audit', `Аудит (${NPC_ACTION_CARDS.length})`, Layers],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded cursor-pointer transition-colors"
              style={{
                backgroundColor: tab === id ? 'rgba(217,138,54,0.22)' : 'transparent',
                border: tab === id ? '1px solid #d98a36' : '1px solid transparent',
                color: tab === id ? '#f4b34d' : 'var(--ink-muted, #9a907e)',
              }}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {tab === 'supercal' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded p-3" style={{ border: '1px solid var(--border-stone, #444035)', backgroundColor: 'rgba(18,20,17,0.72)' }}>
                <div>
                  <div className="font-semibold text-amber-200">Population Supercalibration (изолированный режим)</div>
                  <div className="text-[11px] opacity-75">
                    Автоматический поиск устойчивых параметров на 100 дн. (6 seed) и контрольный прогон 1000 дн. Не меняет текущий мир без нажатия «Применить».
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const res = runPopulationSupercalibration({ days: 100, maxIterations: 10 });
                      setSupercalResult(res);
                      setSupercalNotice('');
                    }}
                    className="px-3 py-1.5 rounded font-medium cursor-pointer"
                    style={{ backgroundColor: 'rgba(217,138,54,0.24)', border: '1px solid #d98a36', color: '#f4b34d' }}
                  >
                    Запустить суперкалибровку
                  </button>
                  {supercalResult && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          applySupercalibrationToWorld(world, supercalResult.bestParams);
                          setSupercalResult({ ...supercalResult, appliedToLiveWorld: true });
                          setSupercalNotice('Лучшие параметры применены к текущему миру.');
                          onWorldMutated?.();
                        }}
                        className="px-3 py-1.5 rounded cursor-pointer"
                        style={{ backgroundColor: 'rgba(72,148,96,0.22)', border: '1px solid #55a870', color: '#9ee0b2' }}
                      >
                        Применить к миру
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const blob = new Blob([exportSupercalibrationJson(supercalResult)], { type: 'application/json' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = 'rzx-population-supercalibration.json';
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        className="px-3 py-1.5 rounded cursor-pointer"
                        style={{ backgroundColor: 'rgba(255,255,255,0.06)', border: '1px solid var(--border-stone, #444035)', color: '#ede4d0' }}
                      >
                        Экспорт JSON
                      </button>
                    </>
                  )}
                </div>
              </div>

              {supercalNotice && (
                <div className="text-[11px] text-emerald-300 px-1">{supercalNotice}</div>
              )}

              {!supercalResult ? (
                <div className="p-6 text-center rounded opacity-70" style={{ border: '1px dashed var(--border-stone, #444035)' }}>
                  Нажмите «Запустить суперкалибровку», чтобы сравнить базовый мир с откалиброванным на горизонте 100 и 1000 игровых дней.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono-num">
                    <StatBox
                      label="Выживание всех 4 (до)"
                      value={`${Math.round(supercalResult.baselineBatch.survivalRateAllFour * 100)}%`}
                      sub={`счёт: ${supercalResult.baselineBatch.meanScore}`}
                    />
                    <StatBox
                      label="Выживание всех 4 (после)"
                      value={`${Math.round(supercalResult.calibratedBatch.survivalRateAllFour * 100)}%`}
                      sub={`счёт: ${supercalResult.calibratedBatch.meanScore} (+${supercalResult.improvementDeltaScore})`}
                    />
                    <StatBox
                      label="Контроль 1000 дней"
                      value={supercalResult.control1000DayReport.allSurvived ? 'УСТОЙЧИВО' : 'ВЫМИРАНИЕ'}
                      sub={`счёт: ${supercalResult.control1000DayReport.score} · смен лидера: ${supercalResult.control1000DayReport.relativeProfile.shareInversionsObserved}`}
                    />
                    <StatBox
                      label="Итераций / агрессия нежити"
                      value={`${supercalResult.iterations.length} / ${Math.round(supercalResult.bestParams.factions.undead.baseAggression * 100)}%`}
                      sub={supercalResult.appliedToLiveWorld ? 'применено к миру' : 'изолировано'}
                    />
                  </div>

                  <div className="rounded p-3 space-y-2" style={{ border: '1px solid var(--border-stone, #444035)', backgroundColor: 'rgba(14,16,13,0.78)' }}>
                    <div className="flex items-center justify-between">
                      <div className="font-semibold text-amber-200">Волнообразная динамика популяций</div>
                      <div className="flex gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setSupercalView('100')}
                          className="px-2 py-0.5 rounded cursor-pointer"
                          style={{ backgroundColor: supercalView === '100' ? 'rgba(217,138,54,0.28)' : 'transparent', border: '1px solid #444035' }}
                        >
                          100 дн.
                        </button>
                        <button
                          type="button"
                          onClick={() => setSupercalView('1000')}
                          className="px-2 py-0.5 rounded cursor-pointer"
                          style={{ backgroundColor: supercalView === '1000' ? 'rgba(217,138,54,0.28)' : 'transparent', border: '1px solid #444035' }}
                        >
                          1000 дн.
                        </button>
                      </div>
                    </div>
                    <PopulationCurveSvg
                      report={supercalView === '1000' ? supercalResult.control1000DayReport : supercalResult.calibratedBatch.reports[0]}
                    />
                    <div className="flex flex-wrap gap-3 text-[10.5px] font-mono-num">
                      <span style={{ color: '#6ba8d6' }}>● Люди</span>
                      <span style={{ color: '#cf6f4e' }}>● Орки</span>
                      <span style={{ color: '#a58cd8' }}>● Нежить</span>
                      <span style={{ color: '#78be84' }}>● Эльфы</span>
                    </div>
                  </div>

                  <div className="rounded p-3 overflow-x-auto" style={{ border: '1px solid var(--border-stone, #444035)', backgroundColor: 'rgba(18,20,17,0.72)' }}>
                    <div className="font-semibold text-amber-200 mb-2">Показатели фракций ({supercalView === '1000' ? '1000 дн.' : '100 дн., seed 101'})</div>
                    <table className="w-full text-[11px] font-mono-num text-left">
                      <thead className="opacity-70 border-b border-white/10">
                        <tr>
                          <th className="py-1 pr-3">Фракция</th>
                          <th className="py-1 pr-3">Мин / Сред / Макс / Итог</th>
                          <th className="py-1 pr-3">Ампл. / Циклы</th>
                          <th className="py-1 pr-3">Кризисы / Восст.</th>
                          <th className="py-1">Осн. причина потерь</th>
                        </tr>
                      </thead>
                      <tbody>
                        {SUPERCAL_SPECIES.map((sp) => {
                          const rep = supercalView === '1000' ? supercalResult.control1000DayReport : supercalResult.calibratedBatch.reports[0];
                          const f = rep.factions[sp];
                          return (
                            <tr key={sp} className="border-t border-white/5">
                              <td className="py-1.5 pr-3 font-sans">{SPECIES_LABEL_RU[sp]}</td>
                              <td className="py-1.5 pr-3">{f.minPop} / {f.meanPop} / {f.maxPop} / {f.finalPop}</td>
                              <td className="py-1.5 pr-3">{f.oscillationAmplitude} / {f.oscillationCycles}</td>
                              <td className="py-1.5 pr-3">{f.crisisCount} / {f.recoveryCount} ({Math.round(f.recoveryProbability * 100)}%)</td>
                              <td className="py-1.5">{f.dominantCauseOfDeath}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'autonomy' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono-num">
                <StatBox
                  label="Заражённые поля"
                  value={`${autonomySnap.infectedFields.length} / ${autonomySnap.fieldsTotal}`}
                  sub={`конверсий: ${autonomySnap.telemetry.livingConvertedToUndead} · очищено: ${autonomySnap.telemetry.fieldsCleansedTotal}`}
                />
                <StatBox
                  label="Износ зданий"
                  value={`${autonomySnap.decayedBuildings.length} / ${autonomySnap.buildingsTotal}`}
                  sub={`ремонтов: ${autonomySnap.telemetry.buildingsMaintainedCount} · сносов: ${autonomySnap.telemetry.buildingsDemolishedCount}`}
                />
                <StatBox
                  label="Патрули и гонцы"
                  value={`${autonomySnap.activePatrols.length} / ${autonomySnap.travelingMessengers.length}`}
                  sub={`кризисов: ${autonomySnap.telemetry.crisisResponsesCount} · донесений: ${autonomySnap.telemetry.messengersDelivered}`}
                />
                <StatBox
                  label="Авто-постройки без NPC"
                  value={autonomySnap.telemetry.nonCausalBuildingsCreated}
                  sub={`эльф. удал.: ${autonomySnap.telemetry.elvenRemoteActionsCount} / отказ: ${autonomySnap.telemetry.elvenRemoteRejectedCount}`}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="rounded p-3 space-y-1.5" style={{ border: '1px solid var(--border-stone, #444035)', backgroundColor: 'rgba(18,20,17,0.7)' }}>
                  <div className="font-semibold text-amber-200">Очаги заражения полей</div>
                  {autonomySnap.infectedFields.length === 0 ? (
                    <div className="text-[11px] opacity-60">Заражённых полей сейчас нет.</div>
                  ) : (
                    autonomySnap.infectedFields.slice(0, 8).map((f) => (
                      <div key={f.fieldId} className="text-[11px] font-mono-num flex justify-between border-t border-white/10 pt-1">
                        <span>{f.fieldId} ({f.stage})</span>
                        <span className="text-[#d98a36]">инт. {Math.round(f.intensity * 100)}% · зерно {Math.round(f.infectedGrainRatio * 100)}% · спавны {f.spawnedUndeadIds.length}/{f.maxSpawnsPerField}</span>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded p-3 space-y-1.5" style={{ border: '1px solid var(--border-stone, #444035)', backgroundColor: 'rgba(18,20,17,0.7)' }}>
                  <div className="font-semibold text-amber-200">Повреждённые и заброшенные постройки</div>
                  {autonomySnap.decayedBuildings.length === 0 ? (
                    <div className="text-[11px] opacity-60">Все постройки в рабочем состоянии.</div>
                  ) : (
                    autonomySnap.decayedBuildings.slice(0, 8).map((b) => (
                      <div key={b.projectId} className="text-[11px] font-mono-num flex justify-between border-t border-white/10 pt-1">
                        <span>{b.buildingType} ({b.speciesStyle})</span>
                        <span className="text-[#d98a36]">{b.status} · прочн. {Math.round(b.structuralIntegrity * 100)}%</span>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded p-3 space-y-1.5" style={{ border: '1px solid var(--border-stone, #444035)', backgroundColor: 'rgba(18,20,17,0.7)' }}>
                  <div className="font-semibold text-amber-200">Локальные намерения конфликта (без Battle)</div>
                  {autonomySnap.recentIntents.length === 0 ? (
                    <div className="text-[11px] opacity-60">Активных намерений конфликта нет.</div>
                  ) : (
                    autonomySnap.recentIntents.slice(-6).reverse().map((ci) => (
                      <div key={ci.npcId} className="text-[10.5px] border-t border-white/10 pt-1 space-y-0.5">
                        <div className="font-mono-num text-[#ede4d0]">{ci.npcId}: <span className="text-[#d98a36]">{ci.intent}</span> (уверенность {Math.round(ci.confidence * 100)}%, {ci.escalationLevel})</div>
                        <div className="opacity-75">Видит: {ci.saw} · Причина: {ci.dangerReason}</div>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded p-3 space-y-1.5" style={{ border: '1px solid var(--border-stone, #444035)', backgroundColor: 'rgba(18,20,17,0.7)' }}>
                  <div className="font-semibold text-amber-200">Кризисный совет и удалённые действия эльфов</div>
                  {autonomySnap.recentCrises.length === 0 && autonomySnap.recentElvenRemote.length === 0 ? (
                    <div className="text-[11px] opacity-60">Записей пока нет.</div>
                  ) : (
                    <>
                      {autonomySnap.recentCrises.slice(-4).reverse().map((cr) => (
                        <div key={cr.id} className="text-[10.5px] border-t border-white/10 pt-1">
                          [{cr.hubId}] {cr.chosenOption} — {cr.summary}
                        </div>
                      ))}
                      {autonomySnap.recentElvenRemote.slice(-4).reverse().map((er) => (
                        <div key={er.id} className="text-[10.5px] border-t border-white/10 pt-1 font-mono-num">
                          Эльф {er.actorId} · {er.kind} ({Math.round(er.distance)}м): {er.succeeded ? 'OK' : `отказ (${er.reason})`}
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'survival' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono-num">
                <StatBox
                  label="Голод / Жажда / Усталость"
                  value={`${Math.round(survivalSnap.avgHunger * 100)}% / ${Math.round(survivalSnap.avgThirst * 100)}% / ${Math.round(survivalSnap.avgFatigue * 100)}%`}
                  sub={`отдыхают: ${survivalSnap.restingNow}, лагерей: ${survivalSnap.activeCamps}`}
                />
                <StatBox
                  label="Питание / Питьё / Доливки"
                  value={`${survivalSnap.telemetry.mealsEatenAutonomous} / ${survivalSnap.telemetry.drinksAutonomous} / ${survivalSnap.telemetry.waterRefillsCount}`}
                  sub={`источников воды: ${survivalSnap.waterSourcesCount}`}
                />
                <StatBox
                  label="Отдых: поле / дом"
                  value={`${survivalSnap.telemetry.fieldRestsCount} / ${survivalSnap.telemetry.homeSleepsCount}`}
                  sub={`привалов: ${survivalSnap.telemetry.campsMadeCount}, смен маршрута: ${survivalSnap.telemetry.routeChangesCount}`}
                />
                <StatBox
                  label="Предотвратимые смерти"
                  value={survivalSnap.telemetry.preventableDeathsCount}
                  sub={`спасено при крит.: ${survivalSnap.telemetry.preventedNearDeathsCount}`}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="rounded p-3 space-y-2" style={{ border: '1px solid var(--border-stone, #444035)', backgroundColor: 'rgba(18,20,17,0.7)' }}>
                  <div className="font-semibold text-amber-200">Социальные передачи и смерти по категориям</div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono-num">
                    <div>Передано еды: {survivalSnap.telemetry.foodSharedCount} (отказ: {survivalSnap.telemetry.foodRefusedCount})</div>
                    <div>Передано воды: {survivalSnap.telemetry.waterSharedCount} (отказ: {survivalSnap.telemetry.waterRefusedCount})</div>
                    <div>Голод: {survivalSnap.telemetry.deathsByCategory.starvation}</div>
                    <div>Обезвоживание: {survivalSnap.telemetry.deathsByCategory.dehydration}</div>
                    <div>Истощение: {survivalSnap.telemetry.deathsByCategory.exhaustion}</div>
                    <div>Бой: {survivalSnap.telemetry.deathsByCategory.combat}</div>
                  </div>
                  <div className="pt-2 border-t border-white/10 space-y-1 max-h-36 overflow-y-auto">
                    {survivalSnap.recentDeaths.length === 0 ? (
                      <div className="text-[11px] opacity-60">Смертей пока нет.</div>
                    ) : (
                      survivalSnap.recentDeaths.map((d) => (
                        <div key={d.id} className="text-[11px] flex items-center justify-between gap-2">
                          <span className="truncate">{d.npcName} ({d.species}) — {d.category}: {d.summary}</span>
                          <span className={d.preventable ? 'text-rose-400 shrink-0' : 'opacity-60 shrink-0'}>
                            {d.preventable ? 'предотвр.' : `еда:${d.foodInPack} вода:${d.waterInPack}`}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded p-3 space-y-2" style={{ border: '1px solid var(--border-stone, #444035)', backgroundColor: 'rgba(18,20,17,0.7)' }}>
                  <div className="font-semibold text-amber-200">Логистика экспедиций</div>
                  {survivalSnap.expeditionReports.length === 0 ? (
                    <div className="text-[11px] opacity-60">Экспедиций пока не отправлено.</div>
                  ) : (
                    <div className="space-y-1.5 max-h-44 overflow-y-auto text-[11px] font-mono-num">
                      {survivalSnap.expeditionReports.map((r) => (
                        <div key={r.expeditionId} className="rounded px-2 py-1 bg-white/5 flex flex-col gap-0.5">
                          <div className="flex justify-between">
                            <span>{r.expeditionId} ({r.readiness})</span>
                            <span>{r.distance}м / ~{r.estimatedSeconds}с</span>
                          </div>
                          <div className="opacity-75">
                            еда:{r.initialFoodSupply} вода:{r.initialWaterSupply} · привалы:{r.campsMade} · смены:{r.routeChanges} · доливки:{r.waterRefills} · {r.lastEventNote}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded p-3 space-y-2" style={{ border: '1px solid var(--border-stone, #444035)', backgroundColor: 'rgba(18,20,17,0.7)' }}>
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-amber-200">Декомпозированный боевой баланс видов (16 параметров)</div>
                  <button
                    type="button"
                    onClick={() => setCombatBench(runCombatBalanceBenchmark([1, 10, 50]))}
                    className="px-2.5 py-1 rounded text-[11px] cursor-pointer"
                    style={{ backgroundColor: 'rgba(217,138,54,0.22)', border: '1px solid #d98a36', color: '#f4b34d' }}
                  >
                    Запустить тест 1v1 / 10v10 / 50v50
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] font-mono-num">
                    <thead>
                      <tr className="opacity-70 text-left border-b border-white/10">
                        <th className="py-1 pr-2">Вид</th>
                        <th className="py-1 pr-2">HP</th>
                        <th className="py-1 pr-2">Сила</th>
                        <th className="py-1 pr-2">Броня</th>
                        <th className="py-1 pr-2">Точность</th>
                        <th className="py-1 pr-2">Скор.ат.</th>
                        <th className="py-1 pr-2">Защита</th>
                        <th className="py-1 pr-2">Мораль</th>
                        <th className="py-1 pr-2">Коорд.</th>
                        <th className="py-1">Боль</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(['human', 'orc', 'undead', 'elf'] as SpeciesId[]).map((sp) => {
                        const c = survivalSnap.combatComponents[sp];
                        return (
                          <tr key={sp} className="border-b border-white/5">
                            <td className="py-1 pr-2 font-sans">{SPECIES_LABEL_RU[sp]}</td>
                            <td className="py-1 pr-2">{c.maxHp}</td>
                            <td className="py-1 pr-2">{c.physicalStrength}</td>
                            <td className="py-1 pr-2">{Math.round(c.armorRating * 100)}%</td>
                            <td className="py-1 pr-2">{Math.round(c.accuracy * 100)}%</td>
                            <td className="py-1 pr-2">{c.attackSpeed}</td>
                            <td className="py-1 pr-2">{Math.round(c.defenseCapability * 100)}%</td>
                            <td className="py-1 pr-2">{Math.round(c.moraleStability * 100)}%</td>
                            <td className="py-1 pr-2">{Math.round(c.coordination * 100)}%</td>
                            <td className="py-1">{Math.round(c.painResistance * 100)}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {combatBench && (
                  <div className="pt-2 border-t border-white/10 grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px] font-mono-num">
                    {combatBench.map((m, idx) => (
                      <div key={idx} className="rounded px-2 py-1 bg-white/5 flex justify-between gap-2">
                        <span>{m.teamSize}v{m.teamSize} {m.spA}/{m.spB}</span>
                        <span>{Math.round(m.winRateA * 100)}% / {Math.round(m.winRateB * 100)}%</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'ecology' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono-num">
                <StatBox label="Трупов всего" value={ecology.corpsesTotal} sub={`пригодных: ${ecology.revivableRemainsCount}`} />
                <StatBox label="Кладбищ / Полей боя" value={`${ecology.cemeteriesCount} / ${ecology.battlefieldsCount}`} sub={`похоронено: ${ecology.graveyardBurials}`} />
                <StatBox label="Кремаций / Оживлений" value={`${ecology.cremations} / ${ecology.reanimations}`} sub={`каннибализм: ${ecology.cannibalismEvents}`} />
                <StatBox label="Вызовов на битву" value={ecology.activeChallengesCount} sub={`подавл. дубликатов: ${ecology.suppressedDuplicates}`} />
              </div>

              <div className="overflow-x-auto rounded" style={{ border: '1px solid var(--border-stone, #444035)' }}>
                <table className="w-full text-left font-mono-num">
                  <thead style={{ backgroundColor: 'rgba(10,12,10,0.6)', color: 'var(--ink-muted, #9a907e)' }}>
                    <tr>
                      <th className="p-2">Фракция</th>
                      <th className="p-2">Живы / Мертвы</th>
                      <th className="p-2">Формы нежити</th>
                      <th className="p-2">Объекты</th>
                      <th className="p-2">Захват / Забр. / Руины</th>
                      <th className="p-2">Кураторство</th>
                      <th className="p-2">Еда / чел.</th>
                      <th className="p-2">Конфликты</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ecology.factions.map((row) => (
                      <tr key={row.species} style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                        <td className="p-2 font-medium">{SPECIES_BIOLOGY[row.species].nameRu}</td>
                        <td className="p-2">{row.aliveCount} / {row.deadCount}</td>
                        <td className="p-2">
                          {row.species === 'undead'
                            ? `ск:${row.undeadForms.skeleton} зм:${row.undeadForms.zombie} пр:${row.undeadForms.wraith}`
                            : '—'}
                        </td>
                        <td className="p-2">
                          {row.species === 'human'
                            ? `пос:${row.humanSettlements}`
                            : row.species === 'orc'
                              ? `лаг:${row.orcCamps}`
                              : row.species === 'elf'
                                ? `шп:${row.elfSettlements}`
                                : `кург:${row.barrows}`}
                        </td>
                        <td className="p-2">{row.capturedCount} / {row.abandonedCount} / {row.ruinedCount}</td>
                        <td className="p-2">{row.custodialCount} (эск: {row.custodialEscalations})</td>
                        <td className="p-2">{row.foodPerCapita}</td>
                        <td className="p-2">{row.internalConflicts}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="text-[11px]" style={{ color: 'var(--ink-muted, #9a907e)' }}>
                Состояния тел: {Object.entries(ecology.corpsesByState).map(([k, v]) => `${k}: ${v}`).join(' · ')}
              </div>
            </>
          )}

          {tab === 'biomes' && world.worldEcology && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono-num">
                <StatBox
                  label="Регионы / Залежи"
                  value={`${Object.keys(world.worldEcology.regions).length} / ${world.worldEcology.deposits.length}`}
                  sub={`истощено событий: ${world.worldEcology.depletionEventsCount}`}
                />
                <StatBox
                  label="Сельхозполя"
                  value={world.worldEcology.fields.length}
                  sub={`акт.: ${world.worldEcology.fields.filter((f) => f.status === 'active').length} · расч.: ${world.worldEcology.fields.filter((f) => f.status === 'clearing').length}`}
                />
                <StatBox
                  label="Замены / Караваны"
                  value={`${world.worldEcology.substitutionsCount} / ${world.worldEcology.tradeCaravansTriggered}`}
                  sub={`потоков: ${world.worldEcology.economicFlows.length}`}
                />
                <StatBox
                  label="O(1) запросы / Тик"
                  value={`${world.worldEcology.spatialQueriesCount}`}
                  sub={`${world.worldEcology.lastEcologyMs.toFixed(2)} мс`}
                />
              </div>

              <div className="flex flex-wrap gap-4 p-2.5 rounded" style={{ backgroundColor: 'rgba(10,12,10,0.45)', border: '1px solid var(--border-stone, #444035)' }}>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={world.ablation.resourceGeographyEnabled !== false}
                    onChange={(e) => {
                      world.ablation.resourceGeographyEnabled = e.target.checked;
                      onWorldMutated?.();
                    }}
                  />
                  <span>География ресурсов и истощение (абляция)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={world.ablation.localResourceKnowledgeEnabled !== false}
                    onChange={(e) => {
                      world.ablation.localResourceKnowledgeEnabled = e.target.checked;
                      onWorldMutated?.();
                    }}
                  />
                  <span>Локальная разведка месторождений (туман)</span>
                </label>
              </div>

              <div className="overflow-x-auto rounded" style={{ border: '1px solid var(--border-stone, #444035)' }}>
                <table className="w-full text-left font-mono-num">
                  <thead style={{ backgroundColor: 'rgba(10,12,10,0.6)', color: 'var(--ink-muted, #9a907e)' }}>
                    <tr>
                      <th className="p-2">Биом</th>
                      <th className="p-2">Регионов</th>
                      <th className="p-2">Лес</th>
                      <th className="p-2">Камень</th>
                      <th className="p-2">Плодородие</th>
                    </tr>
                  </thead>
                  <tbody>
                    {biomeSummary.map((row) => (
                      <tr key={row.biome} style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                        <td className="p-2 flex items-center gap-2">
                          <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: row.colorHex }} />
                          <span>{row.labelRu}</span>
                        </td>
                        <td className="p-2">{row.count}</td>
                        <td className="p-2">{row.avgTimber.toFixed(2)}</td>
                        <td className="p-2">{row.avgStone.toFixed(2)}</td>
                        <td className="p-2">{row.avgFertility.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="p-3 rounded space-y-1.5" style={{ backgroundColor: 'rgba(10,12,10,0.45)', border: '1px solid var(--border-stone, #444035)' }}>
                  <div className="font-medium text-[#ede4d0]">Сельхозполя ({world.worldEcology.fields.length})</div>
                  <div className="space-y-1 max-h-40 overflow-y-auto font-mono-num text-[11px]">
                    {world.worldEcology.fields.slice(0, 16).map((f) => (
                      <div key={f.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">{f.hubId} · {f.soilType} ({f.cropKind})</span>
                        <span style={{ color: f.status === 'active' ? '#9ab07e' : '#f4b34d' }}>
                          {f.status} · ур.{f.yieldPerCycle.toFixed(1)} · сост.{Math.round(f.condition * 100)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="p-3 rounded space-y-1.5" style={{ backgroundColor: 'rgba(10,12,10,0.45)', border: '1px solid var(--border-stone, #444035)' }}>
                  <div className="font-medium text-[#ede4d0]">Экономические потоки</div>
                  <div className="space-y-1 max-h-40 overflow-y-auto font-mono-num text-[11px]">
                    {world.worldEcology.economicFlows.slice(-14).reverse().map((ef) => (
                      <div key={ef.id} className="truncate" style={{ color: ef.kind === 'depletion' ? '#e07a66' : ef.kind === 'trade_caravan' ? '#e6c45c' : 'var(--ink-secondary, #b7ad98)' }}>
                        т.{ef.tick} [{ef.kind}] {ef.note}
                      </div>
                    ))}
                    {world.worldEcology.economicFlows.length === 0 && (
                      <div style={{ color: 'var(--ink-muted, #9a907e)' }}>События истощения, расчистки и торговли появятся по мере симуляции.</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'expeditions' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono-num">
                {ALL_MISSION_TYPES.map((mt) => (
                  <StatBox
                    key={mt}
                    label={mt}
                    value={`${budgets.activeCounts[mt] ?? 0} / ${budgets.limits[mt] ?? 0}`}
                    sub={`отклонено: ${budgets.rejectedByBudget[mt] ?? 0}`}
                  />
                ))}
              </div>
              <div className="text-[11px] font-mono-num" style={{ color: 'var(--ink-muted, #9a907e)' }}>
                Подавлено дубликатов: {world.suppressedDuplicateMissions ?? 0} · Объединено задач: {world.mergedTasksCount ?? 0} · Повторно использовано маршрутов: {world.reusedRoutesCount ?? 0}
              </div>
              <div className="overflow-x-auto rounded" style={{ border: '1px solid var(--border-stone, #444035)' }}>
                <table className="w-full text-left font-mono-num">
                  <thead style={{ backgroundColor: 'rgba(10,12,10,0.6)', color: 'var(--ink-muted, #9a907e)' }}>
                    <tr>
                      <th className="p-2">Тип</th>
                      <th className="p-2">Название</th>
                      <th className="p-2">Статус</th>
                      <th className="p-2">Дист.</th>
                      <th className="p-2">Ожидаемый итог</th>
                      <th className="p-2">Причина / сбой</th>
                    </tr>
                  </thead>
                  <tbody>
                    {world.expeditions.slice(-24).reverse().map((exp) => (
                      <tr key={exp.id} style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                        <td className="p-2 text-[#f4b34d]">{exp.missionType ?? 'colonization'}</td>
                        <td className="p-2">{exp.name}</td>
                        <td className="p-2">{exp.status}</td>
                        <td className="p-2">{exp.distance ?? 0}м</td>
                        <td className="p-2">{exp.expectedOutcome ?? '—'}</td>
                        <td className="p-2">{exp.failureReason ?? exp.reason ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === 'knowledge' && (
            <>
              <div className="flex items-center gap-3">
                <label className="text-[11px]" style={{ color: 'var(--ink-muted, #9a907e)' }}>Субъект наблюдения:</label>
                <select
                  value={knowledgeActorId}
                  onChange={(e) => setKnowledgeActorId(e.target.value)}
                  className="px-2 py-1 rounded text-xs"
                  style={{ backgroundColor: '#0e100d', border: '1px solid var(--border-stone, #444035)', color: '#ede4d0' }}
                >
                  {actorOptions.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono-num">
                <StatBox label="Известно объектов" value={knowledgeCompare.known.length} />
                <StatBox label="Неизвестных поселений" value={knowledgeCompare.unknownHubs.length} />
                <StatBox label="Неизвестных полей боя" value={knowledgeCompare.unknownBattlefields.length} />
                <StatBox label="Устаревших записей" value={knowledgeCompare.staleOrOutdated.length} />
              </div>
              <div className="overflow-x-auto rounded" style={{ border: '1px solid var(--border-stone, #444035)' }}>
                <table className="w-full text-left font-mono-num">
                  <thead style={{ backgroundColor: 'rgba(10,12,10,0.6)', color: 'var(--ink-muted, #9a907e)' }}>
                    <tr>
                      <th className="p-2">Объект</th>
                      <th className="p-2">Тип</th>
                      <th className="p-2">Источник</th>
                      <th className="p-2">Дост.</th>
                      <th className="p-2">Искаж.</th>
                      <th className="p-2">Возраст</th>
                      <th className="p-2">Статус (знан.)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {knowledgeCompare.known.slice(0, 30).map((e) => (
                      <tr key={e.objectId} style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                        <td className="p-2">{e.label}</td>
                        <td className="p-2">{e.objectKind}</td>
                        <td className="p-2">{e.source}</td>
                        <td className="p-2">{Math.round(e.confidence * 100)}%</td>
                        <td className="p-2">{Math.round(e.distortion * 100)}%</td>
                        <td className="p-2">{world.tick - e.lastSeenTick}т{e.isStale ? ' (уст.)' : ''}</td>
                        <td className="p-2">{e.statusHint ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === 'cards' && (() => {
            const libFac = NPC_ACTION_CARDS.filter((c) => Boolean(c.factionProfile || c.speciesReq)).length;
            const libUniv = NPC_ACTION_CARDS.length - libFac;
            const availF = cardStats?.availableFactionTotal ?? 0;
            const availU = cardStats?.availableUniversalTotal ?? 0;
            const consF = cardStats?.consideredFactionTotal ?? 0;
            const consU = cardStats?.consideredUniversalTotal ?? 0;
            const avgF = cardStats && cardStats.factionSpecificSelections > 0 ? (cardStats.factionScoreSum ?? 0) / cardStats.factionSpecificSelections : 0;
            const avgU = cardStats && cardStats.universalSelections > 0 ? (cardStats.universalScoreSum ?? 0) / cardStats.universalSelections : 0;
            const repeatRate = cardStats && cardStats.totalSelections > 0 ? Math.round(((cardStats.repeatSelections ?? 0) / cardStats.totalSelections) * 100) : 0;
            return (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono-num">
                  <StatBox label="1. Библиотека" value={`унив: ${libUniv} · фр: ${libFac}`} sub={`${Math.round((libUniv / Math.max(1, NPC_ACTION_CARDS.length)) * 100)}% / ${Math.round((libFac / Math.max(1, NPC_ACTION_CARDS.length)) * 100)}%`} />
                  <StatBox label="2. Доступно (сум.)" value={`унив: ${availU} · фр: ${availF}`} sub={`откл. недост.: ${cardStats?.rejectedUnavailable ?? 0}`} />
                  <StatBox label="3. В выборке (сум.)" value={`унив: ${consU} · фр: ${consF}`} sub={`повторов: ${repeatRate}%`} />
                  <StatBox label="4. Выбрано" value={`унив: ${cardStats?.universalSelections ?? 0} · фр: ${cardStats?.factionSpecificSelections ?? 0}`} sub={`ср. вес: ${avgU.toFixed(2)} / ${avgF.toFixed(2)} (${factionPct}% фр.)`} />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-num">
                  {(['human', 'undead', 'orc', 'elf'] as const).map((sp) => (
                    <StatBox
                      key={sp}
                      label={SPECIES_BIOLOGY[sp].nameRu}
                      value={`фракц: ${cardStats?.bySpecies[sp].faction ?? 0}`}
                      sub={`унив: ${cardStats?.bySpecies[sp].universal ?? 0}`}
                    />
                  ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 text-[11px]">
                  <div className="p-2.5 rounded space-y-1" style={{ backgroundColor: 'rgba(10,12,10,0.45)', border: '1px solid var(--border-stone, #444035)' }}>
                    <div className="font-medium text-[#ede4d0]">По ситуациям</div>
                    <div className="space-y-0.5 font-mono-num">
                      {Object.entries(cardStats?.bySituation ?? {}).map(([sit, v]) => (
                        <div key={sit} className="flex justify-between">
                          <span>{sit}</span>
                          <span>у:{v.universal} / ф:{v.faction}</span>
                        </div>
                      ))}
                      {Object.keys(cardStats?.bySituation ?? {}).length === 0 && <div style={{ color: 'var(--ink-muted, #9a907e)' }}>Пока нет данных</div>}
                    </div>
                  </div>
                  <div className="p-2.5 rounded space-y-1" style={{ backgroundColor: 'rgba(10,12,10,0.45)', border: '1px solid var(--border-stone, #444035)' }}>
                    <div className="font-medium text-[#ede4d0]">По ролям</div>
                    <div className="space-y-0.5 font-mono-num max-h-28 overflow-y-auto">
                      {Object.entries(cardStats?.byRole ?? {}).slice(0, 10).map(([role, v]) => (
                        <div key={role} className="flex justify-between gap-2">
                          <span className="truncate">{role}</span>
                          <span className="shrink-0">у:{v.universal} / ф:{v.faction}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="p-2.5 rounded space-y-1" style={{ backgroundColor: 'rgba(10,12,10,0.45)', border: '1px solid var(--border-stone, #444035)' }}>
                    <div className="font-medium text-[#ede4d0]">Причины исключения</div>
                    <div className="space-y-0.5 font-mono-num max-h-28 overflow-y-auto">
                      {Object.entries(cardStats?.excludedByReason ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([reason, cnt]) => (
                        <div key={reason} className="flex justify-between gap-2">
                          <span className="truncate">{reason}</span>
                          <span className="shrink-0">{cnt}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto rounded" style={{ border: '1px solid var(--border-stone, #444035)' }}>
                  <table className="w-full text-left font-mono-num">
                    <thead style={{ backgroundColor: 'rgba(10,12,10,0.6)', color: 'var(--ink-muted, #9a907e)' }}>
                      <tr>
                        <th className="p-2">Тик</th>
                        <th className="p-2">NPC (вид / сит.)</th>
                        <th className="p-2">Выбранная карточка</th>
                        <th className="p-2">Итог (Н / З / В)</th>
                        <th className="p-2">Причина победы</th>
                        <th className="p-2">Альтернативы</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(world.cardAuditLog ?? []).slice(0, 25).map((r, idx) => (
                        <tr key={`${r.tick}-${r.subjectId}-${idx}`} style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                          <td className="p-2">{r.tick}</td>
                          <td className="p-2">{r.subjectName} ({r.species}{r.situationType ? ` · ${r.situationType}` : ''})</td>
                          <td className="p-2">
                            <span style={{ color: r.isFactionSpecific ? '#f4b34d' : '#ede4d0' }}>{r.cardName}</span>
                          </td>
                          <td className="p-2">
                            {r.finalWeight.toFixed(2)} ({(r.necessityScore ?? 0).toFixed(2)} / {(r.significanceScore ?? r.rzxResonance).toFixed(2)} / {(r.varietyScore ?? 0).toFixed(2)})
                          </td>
                          <td className="p-2">{r.availabilityReason}</td>
                          <td className="p-2 text-[10px]" style={{ color: 'var(--ink-muted, #9a907e)' }}>
                            {r.competitors.map((c) => `${c.cardName} (${c.weight.toFixed(2)})`).join('; ')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {tab === 'entities' && (
            <div className="overflow-x-auto rounded" style={{ border: '1px solid var(--border-stone, #444035)' }}>
              <table className="w-full text-left font-mono-num">
                <thead style={{ backgroundColor: 'rgba(10,12,10,0.65)', color: 'var(--ink-muted, #9a907e)' }}>
                  <tr>
                    <th className="p-2">Тип сущности</th>
                    <th className="p-2">Ключ</th>
                    <th className="p-2">Всего в мире</th>
                    <th className="p-2">Активно</th>
                    <th className="p-2">Карточек ссылается</th>
                  </tr>
                </thead>
                <tbody>
                  {entityCoverage.map((row) => (
                    <tr key={row.kind} style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                      <td className="p-2 text-[#ede4d0]">{row.labelRu}</td>
                      <td className="p-2 text-[10px]" style={{ color: 'var(--ink-muted, #9a907e)' }}>{row.kind}</td>
                      <td className="p-2">{row.count}</td>
                      <td className="p-2 text-[#f4b34d]">{row.activeCount}</td>
                      <td className="p-2">{row.cardsReferencing}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'audit' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {([
                    ['all', `Все (${cardAudit.length})`],
                    ['booster', `Бустер (${cardAudit.filter((r) => Boolean(r.boosterCode)).length})`],
                    ['legacy', `Старые (${cardAudit.filter((r) => !r.boosterCode).length})`],
                    ['issues', `Проблемы (${cardAudit.filter((r) => r.validation !== 'valid').length})`],
                  ] as const).map(([fId, fLabel]) => (
                    <button
                      key={fId}
                      type="button"
                      onClick={() => setAuditFilter(fId)}
                      className="px-2.5 py-1 rounded text-[11px] cursor-pointer"
                      style={{
                        backgroundColor: auditFilter === fId ? 'rgba(217,138,54,0.22)' : 'rgba(10,12,10,0.45)',
                        border: auditFilter === fId ? '1px solid #d98a36' : '1px solid var(--border-stone, #444035)',
                        color: auditFilter === fId ? '#f4b34d' : 'var(--ink-muted, #9a907e)',
                      }}
                    >
                      {fLabel}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] font-mono-num" style={{ color: '#9ab07e' }}>
                  Валидно: {cardAudit.filter((r) => r.validation === 'valid').length} / {cardAudit.length}
                </span>
              </div>
              <div className="overflow-x-auto rounded max-h-[58vh]" style={{ border: '1px solid var(--border-stone, #444035)' }}>
                <table className="w-full text-left font-mono-num text-[11px]">
                  <thead style={{ backgroundColor: 'rgba(10,12,10,0.85)', color: 'var(--ink-muted, #9a907e)' }}>
                    <tr>
                      <th className="p-1.5">ID</th>
                      <th className="p-1.5">Код</th>
                      <th className="p-1.5">Название</th>
                      <th className="p-1.5">Сущности</th>
                      <th className="p-1.5">Сущ.</th>
                      <th className="p-1.5">Экон.</th>
                      <th className="p-1.5">Рес.</th>
                      <th className="p-1.5">RZX</th>
                      <th className="p-1.5">Физ.</th>
                      <th className="p-1.5">Статус</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAudit.map((row) => (
                      <tr key={row.cardId} style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                        <td className="p-1.5 text-[10px]" style={{ color: 'var(--ink-muted, #9a907e)' }}>{row.cardId}</td>
                        <td className="p-1.5 text-[#f4b34d]">{row.boosterCode ?? '—'}</td>
                        <td className="p-1.5">{row.cardName}</td>
                        <td className="p-1.5 text-[10px]">{row.referencedEntities.join(', ')}</td>
                        <td className="p-1.5">{row.entityExists ? 'Да' : 'Нет'}</td>
                        <td className="p-1.5">{row.economicIntegration ? 'Да' : 'Нет'}</td>
                        <td className="p-1.5">{row.resourceIntegration ? 'Да' : 'Нет'}</td>
                        <td className="p-1.5">{row.rzxIntegration ? 'Да' : 'Нет'}</td>
                        <td className="p-1.5">{row.physicalIntegration ? 'Да' : 'Нет'}</td>
                        <td className="p-1.5" style={{ color: row.validation === 'valid' ? '#9ab07e' : '#e08b55' }}>
                          {row.validation}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'hostility' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <StatBox label="Видовые конфликты" value={world.speciesConflictEventsCount ?? 0} />
                <StatBox label="Группы раскола" value={(world.schismGroups ?? []).filter((g) => g.status !== 'resolved').length} />
                <StatBox label="Связи контроля нежити" value={(world.undeadControlBonds ?? []).filter((b) => b.status === 'active' || b.status === 'unstable').length} sub={`попыток: ${world.controlAttemptsCount ?? 0}`} />
                <StatBox label="Некро-объекты / зоны" value={`${(world.necromanticObjects ?? []).filter((o) => o.status === 'active').length} / ${(world.segregatedZones ?? []).filter((z) => z.status === 'active').length}`} sub={`аним.: ${(world.activeNpcAnimations ?? []).length}`} />
              </div>

              <div className="p-3 rounded" style={{ backgroundColor: 'rgba(10,12,10,0.45)', border: '1px solid var(--border-stone, #444035)' }}>
                <div className="text-xs font-medium text-[#ede4d0] mb-2">Базовая матрица видовой вражды (враждебность / страх / уваж. / обида)</div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px] font-mono-num">
                    <thead>
                      <tr style={{ color: 'var(--ink-muted, #9a907e)' }}>
                        <th className="p-1">Вид → Цель</th>
                        {(['human', 'orc', 'undead', 'elf'] as SpeciesId[]).map((t) => (
                          <th key={t} className="p-1">{SPECIES_LABEL_RU[t]}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(['human', 'orc', 'undead', 'elf'] as SpeciesId[]).map((src) => (
                        <tr key={src} style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                          <td className="p-1 text-[#f4b34d]">{SPECIES_LABEL_RU[src]}</td>
                          {(['human', 'orc', 'undead', 'elf'] as SpeciesId[]).map((dst) => {
                            const v = BASE_SPECIES_MATRIX[src][dst];
                            return (
                              <td key={dst} className="p-1">
                                <span style={{ color: v.hostility >= 0.75 ? '#e07a66' : v.hostility >= 0.4 ? '#f4b34d' : '#9ab07e' }}>
                                  {Math.round(v.hostility * 100)}%
                                </span>
                                <span className="text-[10px] ml-1" style={{ color: 'var(--ink-muted, #9a907e)' }}>
                                  с:{Math.round(v.fear * 100)} у:{Math.round(v.respect * 100)} о:{Math.round(v.resentment * 100)}
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {(world.schismGroups ?? []).length > 0 && (
                <div className="p-3 rounded space-y-1.5" style={{ backgroundColor: 'rgba(10,12,10,0.45)', border: '1px solid var(--border-stone, #444035)' }}>
                  <div className="text-xs font-medium text-[#ede4d0]">Локальные расколы в смешанных поселениях</div>
                  {(world.schismGroups ?? []).slice(0, 10).map((g) => (
                    <div key={g.id} className="flex items-center justify-between text-[11px] font-mono-num">
                      <span>{g.name} ({SPECIES_LABEL_RU[g.species]} → {SPECIES_LABEL_RU[g.targetSpecies]})</span>
                      <span style={{ color: '#e08b55' }}>напряж. {Math.round(g.tension * 100)}% · {g.memberIds.length} уч. · {g.status}</span>
                    </div>
                  ))}
                </div>
              )}

              {(world.undeadControlBonds ?? []).length > 0 && (
                <div className="p-3 rounded space-y-1.5" style={{ backgroundColor: 'rgba(10,12,10,0.45)', border: '1px solid var(--border-stone, #444035)' }}>
                  <div className="text-xs font-medium text-[#ede4d0]">Контроль над нежитью</div>
                  {(world.undeadControlBonds ?? []).slice(0, 10).map((b) => (
                    <div key={b.id} className="flex items-center justify-between text-[11px] font-mono-num">
                      <span>{b.controllerId} ⇒ {b.undeadId} ({b.stage})</span>
                      <span style={{ color: b.status === 'active' ? '#a36bff' : '#e07a66' }}>сила {Math.round(b.strength * 100)}% · {b.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'physical' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <StatBox
                  label="Ресурсов из воздуха"
                  value={physSummary.telemetry.nonPhysicalResourceGranted}
                  sub={`цель: 0 · заблок.: ${physSummary.telemetry.legacyFaucetBlockedCount}`}
                />
                <StatBox
                  label="Карта / параметры"
                  value={`±${physSummary.activeMapHalf}м`}
                  sub={`насыщ. ${physSummary.resourceRichness} · биомы ${physSummary.biomeDiversity}`}
                />
                <StatBox
                  label="Поля и участки"
                  value={`${physSummary.fieldsCount} / ${physSummary.plotsTotal}`}
                  sub={`площадь ${physSummary.areaTotalSqM} м²`}
                />
                <StatBox
                  label="Задачи / перенос"
                  value={`${physSummary.activeTasksTotal} / ${physSummary.inTransitTransfers}`}
                  sub={`ср. доставка ${physSummary.avgDeliveryTicks} т.`}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <StatBox
                  label="Деревья"
                  value={`${physSummary.treesStanding} / ${physSummary.treesTotal}`}
                  sub={`сруб.: ${physSummary.treesFelled} · саженцы: ${physSummary.treesRegrowing}`}
                />
                <StatBox
                  label="Камень и карьеры"
                  value={`${physSummary.rocksRemaining} / ${physSummary.rocksTotal}`}
                  sub={`истощ.: ${physSummary.rocksDepleted} · кар.: ${physSummary.quarriesActive}/${physSummary.quarriesDepleted}`}
                />
                <StatBox
                  label="Произведено / доставлено"
                  value={`${Math.round(physSummary.telemetry.grainDelivered)}з / ${Math.round(physSummary.telemetry.timberDelivered)}д / ${Math.round(physSummary.telemetry.stoneDelivered)}к`}
                  sub={`собрано зерна: ${Math.round(physSummary.telemetry.grainHarvested)}`}
                />
                <StatBox
                  label="Занятые / простаив. NPC"
                  value={`${physSummary.telemetry.busyNpcCount} / ${physSummary.telemetry.idleNpcCount}`}
                  sub={`ср. дистанция: ${physSummary.telemetry.avgNearestResourceDist}м`}
                />
              </div>

              <div
                className="p-3 rounded space-y-2"
                style={{ backgroundColor: 'rgba(10,12,10,0.45)', border: '1px solid var(--border-stone, #444035)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-medium text-[#ede4d0]">
                    Инспектор поселения (включая дальние регионы)
                  </div>
                  <select
                    value={selectedHubId}
                    onChange={(e) => setSelectedHubId(e.target.value)}
                    className="px-2 py-1 rounded bg-[#141613] text-[#ede4d0] border border-[#c8b48a]/30 text-[11px]"
                  >
                    {world.hubs.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} {h.isFarRegion || Math.hypot(h.pos.x, h.pos.z) > 210 ? '(дальнее)' : '(центр)'}
                      </option>
                    ))}
                  </select>
                </div>
                {hubInspect && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono-num">
                    <StatBox
                      label="Склады"
                      value={`${hubInspect.stores.grain}з · ${hubInspect.stores.timber}д · ${hubInspect.stores.stone}к`}
                      sub={`поз. (${Math.round(hubInspect.pos.x)}, ${Math.round(hubInspect.pos.z)})`}
                    />
                    <StatBox
                      label="Деревья рядом (180м)"
                      value={`зд:${hubInspect.treesHealthy} пов:${hubInspect.treesDamagedOrPartial}`}
                      sub={`пень:${hubInspect.treesFelled} саж:${hubInspect.treesRegrowing}`}
                    />
                    <StatBox
                      label="Камень рядом (180м)"
                      value={`цел:${hubInspect.rocksIntact} раз:${hubInspect.rocksChippedOrQuarried}`}
                      sub={`истощ:${hubInspect.rocksDepleted} кар:${hubInspect.quarriesActive}`}
                    />
                    <StatBox
                      label="Активность NPC"
                      value={`${hubInspect.busyResidentsCount}/${hubInspect.residentCount} заняты`}
                      sub={`задач:${hubInspect.activeTasksCount} · обозов:${hubInspect.inTransitTransfersCount}`}
                    />
                  </div>
                )}
              </div>

              {Object.keys(physSummary.telemetry.idleReasons).length > 0 && (
                <div
                  className="p-3 rounded text-[11px] space-y-1"
                  style={{ backgroundColor: 'rgba(10,12,10,0.45)', border: '1px solid var(--border-stone, #444035)' }}
                >
                  <div className="font-medium text-[#c8b48a]">Причины простоя NPC:</div>
                  <div className="flex flex-wrap gap-3 font-mono-num text-[#ede4d0]/85">
                    {Object.entries(physSummary.telemetry.idleReasons).map(([reason, count]) => (
                      <span key={reason}>
                        {reason}: {count}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'settlement' && settleInspect && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-medium text-[#ede4d0]">
                  Поселение: <span className="text-[#d98a36]">{settleInspect.hubName}</span>
                </div>
                <select
                  value={selectedHubId}
                  onChange={(e) => setSelectedHubId(e.target.value)}
                  className="px-2 py-1 rounded bg-[#141613] text-[#ede4d0] border border-[#c8b48a]/30 text-[11px]"
                >
                  {world.hubs.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} {h.isFarRegion || Math.hypot(h.pos.x, h.pos.z) > 210 ? '(дальнее)' : '(центр)'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <StatBox
                  label="Питание и цепочка"
                  value={`${settleInspect.needs.effectiveNutritionPerResident} ед./жит.`}
                  sub={`мельница:${settleInspect.needs.missingMill ? 'нет' : 'да'} · кухня:${settleInspect.needs.missingKitchenOrBakery ? 'нет' : 'да'} · столов.:${settleInspect.needs.missingCanteen ? 'деф.' : 'да'}`}
                />
                <StatBox
                  label="Хранилище и доступ"
                  value={`${Math.round(settleInspect.stocks.grain + settleInspect.stocks.flour + settleInspect.stocks.cooked_food + settleInspect.stocks.timber + settleInspect.stocks.stone)} / ${settleInspect.storageCapacity}`}
                  sub={`отказов: ${settleInspect.telemetry.accessDeniedCount} · хищ.: ${settleInspect.telemetry.accessTheftCount}`}
                />
                <StatBox
                  label="Экипировка и оружие"
                  value={`${settleInspect.armedResidents} / ${settleInspect.totalResidents} вооруж.`}
                  sub={`авто-оружие: ${settleInspect.telemetry.autoWeaponsGranted} (цель 0)`}
                />
                <StatBox
                  label="Проекты и инструменты"
                  value={`${settleInspect.projectsActive.length} акт. / ${settleInspect.projectsOperational.length} действ.`}
                  sub={`пауз(инстр.): ${settleInspect.telemetry.projectsPausedMissingTool} · слом.: ${settleInspect.telemetry.toolsBroken}`}
                />
              </div>

              <div className="p-3 rounded space-y-2" style={{ backgroundColor: 'rgba(10,12,10,0.45)', border: '1px solid var(--border-stone, #444035)' }}>
                <div className="text-xs font-medium text-[#c8b48a]">Абстрактные приказы правителя (задают цель, не строят напрямую):</div>
                <div className="flex flex-wrap gap-1.5">
                  {([
                    ['more_grain', 'Больше зерна'],
                    ['more_food', 'Больше пищи'],
                    ['fortify', 'Укрепить'],
                    ['more_weapons', 'Больше оружия'],
                    ['better_tools', 'Инструменты'],
                    ['expand_storage', 'Расширить склад'],
                    ['prepare_siege', 'К осаде'],
                  ] as Array<[AbstractRulerOrderGoal, string]>).map(([goal, label]) => (
                    <button
                      key={goal}
                      type="button"
                      onClick={() => {
                        issueAbstractRulerOrder(world, settleInspect.hubId, goal, 0.78);
                        onWorldMutated?.();
                      }}
                      className="px-2 py-1 rounded text-[10.5px] cursor-pointer hover:bg-[#d98a36]/30"
                      style={{ backgroundColor: 'rgba(30,32,27,0.9)', border: '1px solid rgba(200,180,138,0.3)', color: '#ede4d0' }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded space-y-1.5 text-[11px] font-mono-num" style={{ backgroundColor: 'rgba(10,12,10,0.45)', border: '1px solid var(--border-stone, #444035)' }}>
                <div className="font-medium text-[#ede4d0]">Запасы цепочек переработки:</div>
                <div className="text-[#c8b48a]">
                  зерно {settleInspect.stocks.grain} · мука {settleInspect.stocks.flour} · гот. пища {settleInspect.stocks.cooked_food} · дерево {settleInspect.stocks.timber} · доски {settleInspect.stocks.planks} · камень {settleInspect.stocks.stone} · блоки {settleInspect.stocks.stone_blocks} · руда {settleInspect.stocks.ore} · металл {settleInspect.stocks.metal} · топливо {settleInspect.stocks.fuel}
                </div>
              </div>

              <div className="p-3 rounded space-y-1.5" style={{ backgroundColor: 'rgba(10,12,10,0.45)', border: '1px solid var(--border-stone, #444035)' }}>
                <div className="text-xs font-medium text-[#ede4d0]">Активные строительные проекты и причинные цепочки</div>
                {settleInspect.projectsActive.length === 0 ? (
                  <div className="text-[11px] text-[#9a907e]">Нет активных строек — жители наблюдают за потребностями.</div>
                ) : (
                  settleInspect.projectsActive.slice(0, 8).map((p) => (
                    <div key={p.projectId} className="text-[11px] border-t border-white/10 pt-1.5 space-y-0.5">
                      <div className="flex justify-between font-mono-num">
                        <span className="text-[#ede4d0]">{p.nameRu} ({p.status})</span>
                        <span className="text-[#d98a36]">{Math.round(p.progress * 100)}% {p.pauseReason ? `· ${p.pauseReason}` : ''}</span>
                      </div>
                      <div className="text-[10px] text-[#9a907e]">
                        Причина: {p.causalChain.need} → RZX({p.causalChain.rzxState}) → {p.causalChain.intent}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {settleInspect.recentLog.length > 0 && (
                <div className="p-3 rounded space-y-1 text-[10.5px] font-mono-num" style={{ backgroundColor: 'rgba(10,12,10,0.45)', border: '1px solid var(--border-stone, #444035)' }}>
                  <div className="text-xs font-medium text-[#c8b48a]">Материальный журнал (последние операции):</div>
                  {settleInspect.recentLog.slice(-6).reverse().map((entry) => (
                    <div key={entry.id} className="text-[#ede4d0]/80">
                      [{entry.tick}] {entry.kind}: {entry.resourceOrItem} ({entry.amount}) — {entry.note}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const StatBox: React.FC<{ label: string; value: string | number; sub?: string }> = ({ label, value, sub }) => (
  <div className="p-2.5 rounded" style={{ backgroundColor: 'rgba(10,12,10,0.52)', border: '1px solid var(--border-stone, #444035)' }}>
    <div className="text-[10px]" style={{ color: 'var(--ink-muted, #9a907e)' }}>{label}</div>
    <div className="text-sm font-medium text-[#ede4d0] mt-0.5">{value}</div>
    {sub && <div className="text-[10px] mt-0.5" style={{ color: 'var(--ink-muted, #9a907e)' }}>{sub}</div>}
  </div>
);

const SPECIES_CURVE_COLOR: Record<SpeciesId, string> = {
  human: '#6ba8d6',
  orc: '#cf6f4e',
  undead: '#a58cd8',
  elf: '#78be84',
};

const PopulationCurveSvg: React.FC<{ report: PopulationRunReport }> = ({ report }) => {
  const pts = report.timeline;
  if (pts.length < 2) return null;
  const W = 720;
  const H = 190;
  const padL = 34;
  const padR = 10;
  const padT = 10;
  const padB = 22;
  const maxPop = Math.max(
    20,
    ...pts.flatMap((p) => [p.pop.human, p.pop.orc, p.pop.undead, p.pop.elf]),
  );
  const maxDay = Math.max(1, pts[pts.length - 1].day);
  const xOf = (d: number) => padL + (d / maxDay) * (W - padL - padR);
  const yOf = (v: number) => padT + (1 - v / maxPop) * (H - padT - padB);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block">
      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = padT + t * (H - padT - padB);
        const val = Math.round(maxPop * (1 - t));
        return (
          <g key={t}>
            <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(255,255,255,0.08)" strokeDasharray="3,3" />
            <text x={padL - 5} y={y + 3} textAnchor="end" fontSize="9" fill="#9a907e">{val}</text>
          </g>
        );
      })}
      {SUPERCAL_SPECIES.map((sp) => {
        const d = pts
          .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${xOf(p.day).toFixed(1)},${yOf(p.pop[sp]).toFixed(1)}`)
          .join(' ');
        return <path key={sp} d={d} fill="none" stroke={SPECIES_CURVE_COLOR[sp]} strokeWidth="2" opacity="0.92" />;
      })}
      <text x={padL} y={H - 5} fontSize="9" fill="#9a907e">День 1</text>
      <text x={W - padR} y={H - 5} textAnchor="end" fontSize="9" fill="#9a907e">День {maxDay}</text>
    </svg>
  );
};

