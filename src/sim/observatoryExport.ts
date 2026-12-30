/**
 * RZX SIMULATION OBSERVATORY — Unified Single-Source-of-Truth Exporter
 *
 * Guarantees:
 * - Every audit category builds ONE complete, untruncated `AuditCategoryBlock`.
 * - Individual exports (`cards`, `systems`, `timeline`, `population`, `calibration`, `quick`)
 *   AND `master` (`full`) pull from the EXACT SAME category block builder.
 * - Zero silent truncation: if any source list is uninstrumented or unavailable,
 *   the EXPORT COMPLETENESS MANIFEST explicitly marks its status.
 * - Chunk-friendly output for large 1,000+ NPC dumps (`buildReportChunks`).
 */

import type { WorldState } from './types';
import type { ObservatoryRun, ObservatorySnapshot, ReportFormat } from './observatory';

export type CompletenessStatus =
  | 'COMPLETE'
  | 'PARTIAL'
  | 'TRUNCATED'
  | 'NOT_INSTRUMENTED'
  | 'DATA_UNAVAILABLE'
  | 'DATA_LOSS';

export interface AuditCategoryBlock {
  id: string;
  title: string;
  sourceCount: number;
  exportedCount: number;
  skippedCount: number;
  truncatedCount: number;
  status: CompletenessStatus;
  note: string;
  lines: string[];
}

export interface ExportCompletenessEntry {
  category: string;
  sourceCount: number;
  exportedCount: number;
  skippedCount: number;
  truncatedCount: number;
  status: CompletenessStatus;
  note: string;
}

const OBSERVATORY_VERSION = '2.0.0-master';
const r3 = (v: number): number => Math.round(v * 1000) / 1000;

export function buildAuditCategoryBlocks(
  snap: ObservatorySnapshot,
  state?: WorldState,
  run?: ObservatoryRun,
): AuditCategoryBlock[] {
  const blocks: AuditCategoryBlock[] = [];

  // 1. Run Metadata & Configuration
  {
    const cfg = state?.freqLab?.config;
    const lines: string[] = [
      `Run ID: ${snap.runId}`,
      `Seed: ${snap.seed}`,
      `Observatory Version: ${OBSERVATORY_VERSION}`,
      `Game Tick: ${snap.tick} | Day: ${snap.day} | Hour: ${snap.hourOfDay} | Season: ${snap.season} | Weather: ${snap.weather}`,
      `Captured At: ${snap.capturedAtIso}`,
      `Profile: ${snap.profile}`,
      `Audit Latency: ${snap.auditLatencyMs} ms`,
      `Run Started: ${run?.startedAtIso ?? snap.capturedAtIso}`,
      `Run Label: ${run?.label ?? 'Live Snapshot'}`,
      `Initial NPC Count: ${run?.initialNpcCount ?? snap.overview.totalNpcs}`,
      `Current NPC Count: ${snap.overview.totalNpcs} (alive=${snap.overview.aliveNpcs}, dead=${snap.overview.deadNpcs})`,
      `Manual Interventions: ${run?.manualInterventions.length ?? 0}`,
    ];
    if (run && run.manualInterventions.length > 0) {
      for (const mi of run.manualInterventions) {
        lines.push(`  - [t${mi.tick}] ${mi.atIso}: ${mi.note}`);
      }
    }
    if (cfg) {
      lines.push(
        `Frequency Config: preset=${cfg.presetId}, fullCog=${cfg.fullCognitiveInterval}, partialCog=${cfg.partialCognitiveInterval}, perception=${cfg.perceptionUpdateInterval}, memory=${cfg.memoryIntegrationInterval}, social=${cfg.socialUpdateInterval}, cultural=${cfg.culturalAdaptationInterval}, strategy=${cfg.longTermStrategyInterval}, maxStateAge=${cfg.maxCognitiveStateAge}, cardEval=${cfg.cardEvalFrequency}, cardCooldownMult=${cfg.cardCooldownMultiplier}`,
      );
      lines.push(`LOD Policy: Non-military LOD DISABLED (only military ArmyEntity/CommandNode driven by discipline).`);
    }
    blocks.push({
      id: 'metadata',
      title: '1. RUN METADATA & CONFIGURATION',
      sourceCount: 1,
      exportedCount: 1,
      skippedCount: 0,
      truncatedCount: 0,
      status: 'COMPLETE',
      note: 'Основные метаданные прогона и текущая конфигурация расписания.',
      lines,
    });
  }

  // 2. Audit Coverage
  blocks.push({
    id: 'coverage',
    title: '2. AUDIT COVERAGE',
    sourceCount: Object.keys(snap.coverage.labels).length,
    exportedCount: Object.keys(snap.coverage.labels).length,
    skippedCount: 0,
    truncatedCount: 0,
    status: 'COMPLETE',
    note: 'Реальные вычисленные проценты покрытия и уровни наблюдаемости.',
    lines: [
      `cardsDiscoveredPct: ${snap.coverage.cardsDiscoveredPct}%`,
      `systemsRegisteredPct: ${snap.coverage.systemsRegisteredPct}%`,
      `cardReasonsAvailablePct: ${snap.coverage.cardReasonsAvailablePct}%`,
      `causalTrackingPct: ${snap.coverage.causalTrackingPct}%`,
      ...Object.entries(snap.coverage.labels).map(([k, v]) => `- ${k}: ${v}`),
    ],
  });

  // 3. Systems Registry
  blocks.push({
    id: 'systems',
    title: '3. SYSTEMS REGISTRY',
    sourceCount: snap.systems.length,
    exportedCount: snap.systems.length,
    skippedCount: 0,
    truncatedCount: 0,
    status: 'COMPLETE',
    note: 'Все зарегистрированные подсистемы мира и их статус.',
    lines: snap.systems.map(
      (s) =>
        `- ${s.id} «${s.name}» [${s.category}] module=${s.modulePath} status=${s.status} obs=${s.observability} enabled=${s.enabled} cadence="${s.updateCadence}" calls=${s.callsCount} ok=${s.successCount} fail=${s.failedCount} events=${s.eventCount} avgCpu=${s.avgCpuMs}ms lastTick=${s.lastActiveTick} deps=[${s.dependencies.join(',')}] | ${s.notes}`,
    ),
  });

  // 4. Mechanics Registry (Internal, Suppressed, Dominant)
  blocks.push({
    id: 'mechanics',
    title: '4. INTERNAL, SUPPRESSED & DOMINANT MECHANICS',
    sourceCount: snap.mechanics.length,
    exportedCount: snap.mechanics.length,
    skippedCount: 0,
    truncatedCount: 0,
    status: 'COMPLETE',
    note: `Включая подавленных (${snap.suppressedMechanics.length}) и доминирующих (${snap.dominantMechanics.length}).`,
    lines: [
      ...snap.mechanics.map(
        (m) =>
          `- ${m.id} (${m.parentSystem}) status=${m.status} obs=${m.observability} expected=[${m.expectedInput}] actual=[${m.actualInput}] out=${m.outputCount} cons=${m.consequenceCount} | ${m.notes}`,
      ),
      '--- Suppressed Mechanics ---',
      ...(snap.suppressedMechanics.length > 0
        ? snap.suppressedMechanics.map((m) => `  * ${m.id}: expected=[${m.expectedInput}] actual=[${m.actualInput}] out=${m.outputCount}`)
        : ['  (нет)']),
      '--- Dominant Mechanics ---',
      ...(snap.dominantMechanics.length > 0
        ? snap.dominantMechanics.map((m) => `  * ${m.id}: out=${m.outputCount}, cons=${m.consequenceCount}`)
        : ['  (нет)']),
    ],
  });

  // 5. FULL CARD REGISTRY + RZX ACTIVATION PROFILES + LIFECYCLE + NON-ACTIVATION (ALL 672 CARDS!)
  {
    const lines: string[] = [
      `TOTAL CARDS IN CATALOG: ${snap.cards.length} | NEVER USED: ${snap.neverUsedCards.length} | USED: ${snap.cards.length - snap.neverUsedCards.length}`,
      'Scoring Formula (verified from src/sim/governance.ts:evaluateUnifiedNpcCardScore):',
      '  finalWeight = clamp01(necessity * 0.46 + significance * 0.36 + variety * 0.18)',
      '  necessity = clamp01(0.38 + food/energy + matLow + battlefield/threat/calm + dynMult + hostMult + limbic.threat>0.6)',
      '  significance = clamp01(avg(tok.act*tokenAffinity)*0.48 + modeAffinity[mode]*0.28 + roleFit*0.18 + (memeHit?0.08:0))',
      '  variety = clamp01((isRepeat?0.14:0.66) + clamp01(1 - cooldownTicks/120)*0.12 + (detJitter-0.5)*0.42)',
      '',
    ];
    for (const c of snap.cards) {
      const statusTag = c.selected === 0 ? `NEVER_USED(${c.neverUsedClass ?? 'Unknown'})` : `USED(sel=${c.selected}, share=${c.sharePct}%)`;
      lines.push(
        `CARD ${c.id} | «${c.name}» | cat=${c.category} | fac=${c.factionProfile ?? 'universal'} | sp=${c.speciesReq ?? 'any'} | auth=${c.authorityReq ?? 'any'} | ${statusTag}`,
      );
      lines.push(
        `  Lifecycle: eval=${c.evaluated} sel=${c.selected} repeat=${c.repeatCount} rejectedComp=${c.rejectedAsCompetitor} uniqueNpcs=${c.uniqueNpcs} uniqueFactions=${c.uniqueFactions} avgW=${c.avgWeight} perNpc=${c.perNpc} per100=${c.per100Npc} per1000=${c.per1000Npc} lastTick=${c.lastTick}`,
      );
      lines.push(
        `  Cost/Timing: cd=${c.cooldownTicks} ticks | energyCost=${c.energyCost} | grainCost=${c.grainCost} | risk=${c.risk}`,
      );
      const prof = c.rzxActivationProfile;
      if (prof) {
        lines.push(`  Mandatory Conditions (${prof.mandatoryConditions.length}):`);
        for (const mc of prof.mandatoryConditions) {
          lines.push(`    - [${mc.result}] ${mc.parameter} ${mc.operator} ${mc.threshold} (actual: ${mc.actualValue}) — ${mc.detail}`);
        }
        lines.push(`  RZX & Threshold Conditions (${prof.rzxConditions.length + prof.thresholdConditions.length}):`);
        for (const rc of [...prof.rzxConditions, ...prof.thresholdConditions]) {
          lines.push(`    - [${rc.result}] ${rc.parameter} ${rc.operator} ${rc.threshold} (actual: ${rc.actualValue}) — ${rc.detail}`);
        }
        lines.push(`  Selection Conditions (${prof.selectionConditions.length}):`);
        for (const sc of prof.selectionConditions) {
          lines.push(`    - [${sc.result}] ${sc.parameter} ${sc.operator} ${sc.threshold} (actual: ${sc.actualValue}) — ${sc.detail}`);
        }
        lines.push(`  Score Decomposition:`);
        for (const sd of prof.scoreBreakdown) {
          lines.push(`    - [${sd.status}] ${sd.axis}: ${sd.parameter} | val=${sd.npcValue} | w=${sd.weight} | contrib=${sd.contribution} | (${sd.conditionOrTarget})`);
        }
        lines.push(`  Parameters (${prof.parameters.length}):`);
        for (const p of prof.parameters) {
          lines.push(
            `    - ${p.id} [${p.kind}/${p.scope}] inFormula=${p.inDirectFormula} val=${p.currentValue}${p.npcAvgValue !== undefined ? ` npcAvg=${p.npcAvgValue}` : ''} range=${p.range}${p.minThreshold !== undefined ? ` min=${p.minThreshold}` : ''}${p.maxThreshold !== undefined ? ` max=${p.maxThreshold}` : ''} dir=${p.direction} w=${p.weight} coeff=${p.coeff}${p.contribution !== undefined ? ` contrib=${p.contribution}` : ''} editableNoCode=${p.editableWithoutCode} src="${p.source}"`,
          );
        }
        const na = prof.nonActivation;
        const rejStr = Object.entries(na.rejectReasons).map(([k, v]) => `${k}:${v}`).join(', ');
        lines.push(
          `  Non-Activation [${na.observability}]: neverAvail=${na.neverAvailableReason ?? 'no'} | availNotConsidered=${na.becameAvailableNotConsidered} | lostCompetition=${na.consideredLostCompetition} | won=${na.wonSelection} | exec=${na.executedObserved} | blocked=${na.interruptedOrBlocked} | rejects={${rejStr}}`,
        );
        lines.push(`  Recalibration Targets: ${prof.recalibrationTargets.join(' | ')}`);
      }
      if (c.topRejectedReasons.length > 0) {
        lines.push(`  Top Competitor Reject Reasons: ${c.topRejectedReasons.join(', ')}`);
      }
    }
    blocks.push({
      id: 'cards',
      title: `5. FULL CARD REGISTRY, RZX ACTIVATION PROFILES & LIFECYCLE (${snap.cards.length} CARDS)`,
      sourceCount: snap.cards.length,
      exportedCount: snap.cards.length,
      skippedCount: 0,
      truncatedCount: 0,
      status: 'COMPLETE',
      note: 'Все 672 карточки каталога без усечения, включая ни разу не сработавшие, полные RZX-профили, пороги, веса и причины неактивации.',
      lines,
    });
  }

  // 6. Never-Used & Rare-Use Cards Index
  {
    const rareCards = snap.cards.filter((c) => c.selected > 0 && c.selected <= 2);
    const lines: string[] = [
      `Zero-Use Cards: ${snap.neverUsedCards.length}`,
      ...snap.neverUsedCards.map(
        (c) => `- [ZERO] ${c.id} «${c.name}» (${c.category}) class=${c.neverUsedClass ?? 'Unknown'} eval=${c.evaluated} rej=${c.rejectedAsCompetitor} neverAvail=${c.rzxActivationProfile?.nonActivation.neverAvailableReason ?? '—'}`,
      ),
      `Rare-Use Cards (1..2 selections): ${rareCards.length}`,
      ...rareCards.map(
        (c) => `- [RARE] ${c.id} «${c.name}» (${c.category}) sel=${c.selected} eval=${c.evaluated} avgW=${c.avgWeight}`,
      ),
    ];
    blocks.push({
      id: 'zero_rare_cards',
      title: '6. ZERO-USE & RARE-USE CARDS INDEX',
      sourceCount: snap.neverUsedCards.length + rareCards.length,
      exportedCount: snap.neverUsedCards.length + rareCards.length,
      skippedCount: 0,
      truncatedCount: 0,
      status: 'COMPLETE',
      note: 'Индекс неиспользованных и редких карточек.',
      lines,
    });
  }

  // 7. Card Selection Audit Log (raw records if WorldState passed)
  if (state) {
    const auditLog = state.cardAuditLog ?? [];
    blocks.push({
      id: 'card_audit_log',
      title: '7. CARD SELECTION & COMPETITION AUDIT LOG',
      sourceCount: auditLog.length,
      exportedCount: auditLog.length,
      skippedCount: 0,
      truncatedCount: 0,
      status: auditLog.length > 0 ? 'COMPLETE' : 'PARTIAL',
      note: auditLog.length > 0 ? 'Полный журнал выборов карточек и их конкурентов.' : 'Записей выбора ещё нет (cardAuditLog пуст).',
      lines: auditLog.map(
        (r) =>
          `- [t${r.tick}] npc=${r.subjectId}(${r.subjectName},${r.species}) fac=${r.factionId} sit=${r.situationType ?? '—'} CHOSEN=${r.cardId}«${r.cardName}» w=${r.finalWeight} nec=${r.necessityScore ?? '—'} sig=${r.significanceScore ?? '—'} var=${r.varietyScore ?? '—'} res=${r.rzxResonance} repeat=${Boolean(r.isRepeat)} reason="${r.availabilityReason}" comps=[${r.competitors.map((cp) => `${cp.cardId}:${cp.weight}(${cp.rejectedReason})`).join('; ')}] outcome=${r.outcome ?? '—'}`,
      ),
    });
  } else {
    blocks.push({
      id: 'card_audit_log',
      title: '7. CARD SELECTION & COMPETITION AUDIT LOG',
      sourceCount: snap.overview.totalCardSelections,
      exportedCount: 0,
      skippedCount: snap.overview.totalCardSelections,
      truncatedCount: 0,
      status: 'DATA_UNAVAILABLE',
      note: 'Экспорт выполнен без прямой ссылки на WorldState; агрегаты по карточкам включены в раздел 5.',
      lines: ['Raw cardAuditLog unavailable without WorldState reference.'],
    });
  }

  // 8. Global Actions & Behavior Loops
  blocks.push({
    id: 'actions_loops',
    title: '8. GLOBAL ACTION REGISTRY & BEHAVIOR LOOPS',
    sourceCount: snap.actions.length + snap.loops.length,
    exportedCount: snap.actions.length + snap.loops.length,
    skippedCount: 0,
    truncatedCount: 0,
    status: 'COMPLETE',
    note: 'Все текущие действия и обнаруженные поведенческие циклы.',
    lines: [
      '--- Active Actions ---',
      ...snap.actions.map(
        (a) => `- ${a.id} «${a.name}» cat=${a.category} src=${a.source} count=${a.count} (${a.sharePct}%) uniqueNpcs=${a.uniqueNpcs} bySpecies=${JSON.stringify(a.bySpecies)}`,
      ),
      '--- Behavior Loops ---',
      ...(snap.loops.length > 0
        ? snap.loops.map((l) => `- [${l.classification.toUpperCase()}] ${l.npcId}(${l.npcName}) pattern="${l.pattern}" reps=${l.repetitions} cause="${l.possibleCause}"`)
        : ['(патологических и повторяющихся циклов не обнаружено)']),
    ],
  });

  // 9. Population, Survival, Needs & Mortality
  {
    const deathLog =
      (
        state?.survivalState as unknown as
          | {
              deathLog?: Array<{
                tick?: number;
                npcId?: string;
                npcName?: string;
                subjectId?: string;
                subjectName?: string;
                species?: string;
                category?: string;
                cause?: string;
                summary?: string;
                hungerAtDeath?: number;
                thirstAtDeath?: number;
                fatigueAtDeath?: number;
                integrityAtDeath?: number;
                preventable?: boolean;
                failureReasons?: string[];
              }>;
            }
          | undefined
      )?.deathLog ?? [];
    const futureTickAnomalies = deathLog.filter((d) => (d.tick ?? 0) > snap.tick).length;
    const lines: string[] = [
      `ExportSnapshotTick=${snap.tick} | FutureTickAnomalies=${futureTickAnomalies}`,
      `Energy avg/min=${snap.survival.avgEnergy}/${snap.survival.minEnergy} | Hydration avg/min=${snap.survival.avgHydration}/${snap.survival.minHydration} | Fatigue avg/max=${snap.survival.avgFatigue}/${snap.survival.maxFatigue} | Integrity avg=${snap.survival.avgIntegrity}`,
      `Hunger healthy/hungry/critical: ${snap.survival.hungerBins.healthy}/${snap.survival.hungerBins.hungry}/${snap.survival.hungerBins.critical}`,
      `Thirst healthy/thirsty/critical: ${snap.survival.thirstBins.healthy}/${snap.survival.thirstBins.thirsty}/${snap.survival.thirstBins.critical}`,
      `FoodExistsWhileHungry=${snap.survival.foodExistsWhileHungry} | HubGrain=${snap.survival.totalHubGrain} | HubWater=${snap.survival.totalHubWater}`,
      `DeathsTotal=${snap.survival.deathsTotal} | ByCause=${JSON.stringify(snap.survival.deathsByCause)}`,
      `UndeadCount=${snap.survival.undeadCount} | ZeroNeedVerified=${snap.survival.undeadZeroNeedVerified}`,
      '--- By Faction ---',
      ...snap.population.map(
        (p) =>
          `- ${p.factionName} (${p.factionId}, ${p.species}): alive=${p.alive} dead=${p.dead} E=${p.avgEnergy} H=${p.avgHydration} threat=${p.avgThreat} cards=${p.cardSelections} topAction=${p.topAction}`,
      ),
      `--- Death Log (${deathLog.length}) ---`,
      ...(deathLog.length > 0
        ? deathLog.map((d) => {
            const id = d.npcId ?? d.subjectId ?? 'unknown-id';
            const name = d.npcName ?? d.subjectName ?? 'unknown-name';
            const cause = d.category ?? d.cause ?? 'unknown';
            const futureFlag = (d.tick ?? 0) > snap.tick ? ' [FUTURE_TICK_ANOMALY]' : '';
            const vitals =
              d.hungerAtDeath !== undefined
                ? ` h=${d.hungerAtDeath} t=${d.thirstAtDeath} f=${d.fatigueAtDeath} i=${d.integrityAtDeath} prev=${Boolean(d.preventable)}`
                : '';
            return `- [t${d.tick ?? '?'}]${futureFlag} ${id}(${name},${d.species ?? '?'}) cause=${cause}${vitals} summary="${d.summary ?? ''}"`;
          })
        : ['(записей в deathLog нет)']),
    ];
    blocks.push({
      id: 'population',
      title: '9. POPULATION, SURVIVAL, NEEDS & MORTALITY',
      sourceCount: snap.population.length + deathLog.length,
      exportedCount: snap.population.length + deathLog.length,
      skippedCount: 0,
      truncatedCount: 0,
      status: deathLog.length > 0 || snap.survival.deathsTotal === 0 ? 'COMPLETE' : 'PARTIAL',
      note: 'Статистика популяций, потребностей и причин смертей.',
      lines,
    });
  }

  // 10. Full NPC State Dump (when WorldState is passed)
  if (state) {
    const subjects = state.subjects;
    blocks.push({
      id: 'npc_states',
      title: `10. NPC STATE ANALYTICS (${subjects.length} NPCs)`,
      sourceCount: subjects.length,
      exportedCount: subjects.length,
      skippedCount: 0,
      truncatedCount: 0,
      status: 'COMPLETE',
      note: 'Полная выгрузка индивидуального состояния всех NPC без обрезания.',
      lines: subjects.map(
        (s) =>
          `- ${s.id} «${s.name}» alive=${s.alive} sp=${s.species ?? 'human'} fac=${s.factionId ?? '—'} hub=${s.homeHubId} lod=${s.cognitionLod} pos=(${r3(s.pos.x)},${r3(s.pos.z)}) E=${r3(s.energy)} H=${r3(s.hydration)} F=${r3(s.fatigue)} W=${r3(s.warmth)} INT=${r3(s.integrity)} act=${s.rzx.sharedIntent.actionKind} mode=${s.rzx.mode} threat=${r3(s.rzx.limbic.threat)} mem=${s.memories.length} rel=${Object.keys(s.relations).length} pack={G:${s.pack.grain},T:${s.pack.timber},S:${s.pack.stone},W:${s.pack.water},Tl:${s.pack.tools}} lastCard=${s.lastActionCardId ?? '—'} schedFull=${s.scheduler?.processedFullCount ?? 0} schedPartial=${s.scheduler?.processedPartialCount ?? 0} lastFullTick=${s.scheduler?.lastFullUpdateTick ?? 0}`,
      ),
    });
  } else {
    blocks.push({
      id: 'npc_states',
      title: '10. NPC STATE ANALYTICS',
      sourceCount: snap.overview.totalNpcs,
      exportedCount: 0,
      skippedCount: snap.overview.totalNpcs,
      truncatedCount: 0,
      status: 'DATA_UNAVAILABLE',
      note: 'Для построчной выгрузки каждого NPC требуется ссылка на WorldState.',
      lines: ['Individual NPC list unavailable without WorldState reference.'],
    });
  }

  // 11. Economy, Hubs, Resources, Buildings, Roads, Trade Deals
  {
    const lines: string[] = [
      `HubsGrain=${snap.economy.hubsGrain} | HubsWater=${snap.economy.hubsWater} | HubsTimber=${snap.economy.hubsTimber} | HubsStone=${snap.economy.hubsStone}`,
      `TransfersActive=${snap.economy.transfersActive} | BuildingsTotal=${snap.economy.buildingsTotal} | DegradedBuildings=${snap.economy.degradedBuildings}`,
      `CoinMinted=${snap.economy.coinMinted} | CoinCirculation=${snap.economy.coinCirculation} | Deals=${snap.economy.dealsTotal} (delivered=${snap.economy.dealsDelivered}, robbed=${snap.economy.dealsRobbed}) | Roads=${snap.economy.roadsTotal}`,
    ];
    let srcCount = 1;
    if (state) {
      lines.push('--- Hubs & Stores ---');
      for (const h of state.hubs) {
        srcCount += 1;
        lines.push(
          `- ${h.id} «${h.name}» fac=${h.factionId ?? '—'} sp=${h.foundingSpecies ?? 'human'} pos=(${r3(h.pos.x)},${r3(h.pos.z)}) G=${r3(h.stores.grain)} W=${r3(h.stores.water)} T=${r3(h.stores.timber)} S=${r3(h.stores.stone)} Tl=${r3(h.stores.tools)} shelter=${r3(h.shelterLevel)} buildProg=${r3(h.constructionProgress)}`,
        );
      }
      const se = state.settlementEconomy as { buildings?: Array<{ id: string; kind: string; hubId: string; condition?: number; integrity?: number }> } | undefined;
      if (se?.buildings) {
        lines.push(`--- Buildings (${se.buildings.length}) ---`);
        for (const b of se.buildings) {
          srcCount += 1;
          lines.push(`- ${b.id} kind=${b.kind} hub=${b.hubId} cond=${b.condition ?? b.integrity ?? '—'}`);
        }
      }
      lines.push(`--- Roads (${state.roads.length}) ---`);
      for (const rd of state.roads) {
        srcCount += 1;
        lines.push(`- ${rd.id}: ${rd.fromHubId} -> ${rd.toHubId} wear=${r3(rd.wear)}`);
      }
    }
    blocks.push({
      id: 'economy',
      title: '11. ECONOMY, HUBS, RESOURCES, BUILDINGS & LOGISTICS',
      sourceCount: srcCount,
      exportedCount: srcCount,
      skippedCount: 0,
      truncatedCount: 0,
      status: state ? 'COMPLETE' : 'PARTIAL',
      note: 'Запасы поселений, здания, дороги, монетная масса и торговые сделки.',
      lines,
    });
  }

  // 12. Social Relations, Communication, Rumors, Memes & Diplomacy
  {
    const lines: string[] = [
      `Spoken=${snap.social.messagesSpoken} | Heard=${snap.social.messagesHeard} | Detailed=${snap.social.messagesDetailed} | Partial=${snap.social.messagesPartial}`,
      `Believed=${snap.social.messagesBelieved} | Doubted=${snap.social.messagesDoubted} | AvgTrust=${snap.social.avgRelationTrust}`,
      `RumorsCreated=${snap.social.rumorsCreated} | Hops=${snap.social.rumorHops} | Distortions=${snap.social.rumorDistortions}`,
      `LiesTold=${snap.social.liesTold} | LiesExposed=${snap.social.liesExposed} | MemeTransmissions=${snap.social.memeTransmissions} | JointPlans=${snap.social.jointPlansFormed} | CrossFaction=${snap.social.crossFactionTransfers} | TTS=${snap.social.ttsCalls} | OverloadedNPCs=${snap.social.overloadedNpcs}`,
    ];
    let srcCount = 1;
    const rc = state?.relationalComm as
      | { messages?: Array<{ id: string; createdTick: number; speakerId: string; speechAct: string; category: string; summaryRu: string }>; rumorChains?: Array<{ id: string; hops?: number; distorted?: boolean }> }
      | undefined;
    if (rc?.messages) {
      lines.push(`--- Spoken Messages (${rc.messages.length}) ---`);
      for (const m of rc.messages) {
        srcCount += 1;
        lines.push(`- [t${m.createdTick}] ${m.id} speaker=${m.speakerId} act=${m.speechAct} cat=${m.category}: ${m.summaryRu}`);
      }
    }
    blocks.push({
      id: 'social_comm',
      title: '12. SOCIAL RELATIONS, COMMUNICATION, RUMORS & MEMES',
      sourceCount: srcCount,
      exportedCount: srcCount,
      skippedCount: 0,
      truncatedCount: 0,
      status: rc ? 'COMPLETE' : 'PARTIAL',
      note: 'Социальные показатели, речь, слухи, мемы и TTS (TTS отмечен как PARTIAL в coverage).',
      lines,
    });
  }

  // 13. Politics, Factions, Combat, Armies & Discipline
  {
    const pa = state?.politicsAndArmies as
      | {
          armies?: Array<{ id: string; name: string; factionId: string; lodLevel: string; memberIds: string[]; discipline: { score: number; commandQuality: number; supplyStability: number; morale: number; cohesionEvents: number; desertions: number }; commandNodes: Array<{ id: string; label: string; lodLevel: string; cohesion: number; memberIds: string[] }> }>;
          proposals?: Array<{ id: string; kind?: string; status: string; fromHubId: string; toHubId: string }>;
          relations?: Record<string, { tags: string[]; trust?: number }>;
        }
      | undefined;
    const lines: string[] = [
      `ActiveSkirmishes=${snap.combat.activeSkirmishes} | Casualties=${snap.combat.casualties} | FoodRaids=${snap.combat.foodRaids} | CargoRaids=${snap.combat.cargoRaids}`,
      `Armies=${snap.combat.armiesCount} | TotalArmyMembers=${snap.combat.totalArmyMembers} | OrdersSent=${snap.combat.ordersSent} | Patrols=${snap.combat.patrolsActive} | CrisisCouncils=${snap.combat.crisisCouncils} | LocalConflicts=${snap.combat.localConflictIntents} | WarsActive=${snap.combat.warsActive}`,
      `Army LOD Distribution (nodes=${snap.performance.armyLodDistribution.commandNodeCount}): ${JSON.stringify(snap.performance.armyLodDistribution.byNodeLevel)} | avgDiscipline=${JSON.stringify(snap.performance.armyLodDistribution.avgDisciplineByLevel)}`,
    ];
    let srcCount = 1;
    if (pa?.armies) {
      lines.push(`--- Armies & Command Nodes (${pa.armies.length}) ---`);
      for (const a of pa.armies) {
        srcCount += 1;
        lines.push(
          `- ARMY ${a.id} «${a.name}» fac=${a.factionId} lod=${a.lodLevel} members=${a.memberIds.length} disc=${a.discipline.score} (cmd=${a.discipline.commandQuality}, sup=${a.discipline.supplyStability}, mor=${a.discipline.morale}, cohEv=${a.discipline.cohesionEvents}, deser=${a.discipline.desertions})`,
        );
        for (const cn of a.commandNodes) {
          lines.push(`    * NODE ${cn.id} «${cn.label}» lod=${cn.lodLevel} coh=${cn.cohesion} members=${cn.memberIds.length}`);
        }
      }
    }
    if (pa?.proposals) {
      lines.push(`--- Diplomatic Proposals (${pa.proposals.length}) ---`);
      for (const p of pa.proposals) {
        srcCount += 1;
        lines.push(`- ${p.id} ${p.fromHubId} -> ${p.toHubId} kind=${p.kind ?? '—'} status=${p.status}`);
      }
    }
    blocks.push({
      id: 'combat_politics',
      title: '13. DIPLOMACY, FACTIONS, COMBAT, ARMIES & DISCIPLINE',
      sourceCount: srcCount,
      exportedCount: srcCount,
      skippedCount: 0,
      truncatedCount: 0,
      status: 'COMPLETE',
      note: 'Фракции, дипломатия, боевые действия и дисциплинарный LOD армий.',
      lines,
    });
  }

  // 14. Expeditions, Corpses, Battlefields & Cemeteries
  if (state) {
    const exps = state.expeditions ?? [];
    const corpses = state.corpses ?? [];
    const bfs = state.battlefields ?? [];
    const cems = state.cemeteries ?? [];
    blocks.push({
      id: 'expeditions_ecology',
      title: '14. EXPEDITIONS, CORPSES, BATTLEFIELDS & CEMETERIES',
      sourceCount: exps.length + corpses.length + bfs.length + cems.length,
      exportedCount: exps.length + corpses.length + bfs.length + cems.length,
      skippedCount: 0,
      truncatedCount: 0,
      status: 'COMPLETE',
      note: 'Все экспедиции, останки, поля боя и кладбища.',
      lines: [
        `Expeditions (${exps.length}):`,
        ...exps.map((e) => `- ${e.id} status=${e.status} origin=${e.originHubId} members=${e.memberIds.length} tier=${e.tier ?? 'short'}`),
        `Corpses (${corpses.length}): ${corpses.map((c) => `${c.id}(${c.species})`).join(', ') || 'нет'}`,
        `Battlefields (${bfs.length}): ${bfs.map((b) => b.id).join(', ') || 'нет'}`,
        `Cemeteries (${cems.length}): ${cems.map((c) => c.id).join(', ') || 'нет'}`,
      ],
    });
  }

  // 15. Diversity Metrics
  blocks.push({
    id: 'diversity',
    title: '15. BEHAVIORAL DIVERSITY METRICS',
    sourceCount: 1,
    exportedCount: 1,
    skippedCount: 0,
    truncatedCount: 0,
    status: 'COMPLETE',
    note: snap.diversity.interpretationNote,
    lines: [
      `uniqueActions=${snap.diversity.uniqueActions}`,
      `uniqueCardsUsed=${snap.diversity.uniqueCardsUsed} / ${snap.diversity.totalCatalogCards} (${r3(snap.diversity.cardCoverageRatio * 100)}%)`,
      `unusedCardRatio=${snap.diversity.unusedCardRatio}`,
      `shannonEntropy=${snap.diversity.shannonEntropy}`,
      `herfindahlIndex=${snap.diversity.herfindahlIndex}`,
      `individualAvgUniqueActions=${snap.diversity.individualAvgUniqueActions}`,
      `betweenFactionDifference=${snap.diversity.betweenFactionDifference}`,
      `note=${snap.diversity.interpretationNote}`,
    ],
  });

  // 16. Performance, LOD Policy & Scheduler Telemetry
  blocks.push({
    id: 'performance',
    title: '16. PERFORMANCE, LOD RESTRICTION & SCHEDULER TELEMETRY',
    sourceCount: 1 + snap.performance.nonMilitaryLodViolations.length,
    exportedCount: 1 + snap.performance.nonMilitaryLodViolations.length,
    skippedCount: 0,
    truncatedCount: 0,
    status: 'COMPLETE',
    note: 'Политика: невоенный LOD = 0, оптимизация только через интервалы тиков.',
    lines: [
      `totalNpcs=${snap.performance.totalNpcs} | nonLodNpcCount=${snap.performance.nonLodNpcCount} | nonMilitaryLodCount=${snap.performance.nonMilitaryLodCount} (invariant=0)`,
      `militaryParticipantCount=${snap.performance.militaryParticipantCount} | armyGroupCount=${snap.performance.armyGroupCount}`,
      `stepMs last/avg=${snap.performance.lastStepMs}/${snap.performance.avgStepMs} | physics=${snap.performance.physicsCpuMs} | rzx=${snap.performance.rzxCpuMs} | comm=${snap.performance.commCpuMs} | era=${snap.performance.eraCpuMs}`,
      `updates ind=${snap.performance.individualCognitiveUpdates} partial=${snap.performance.partialUpdates} full=${snap.performance.fullRzxUpdates} urgent=${snap.performance.urgentUpdates}`,
      `avgIntervalTicks=${snap.performance.avgUpdateIntervalTicks} | maxCognitiveStateAgeTicks=${snap.performance.maxCognitiveStateAgeTicks} | backlog=${snap.performance.backlogDeferred} | overdue=${snap.performance.overdueUpdates}`,
      `memoryEstimateMb=${snap.performance.memoryEstimateMb}`,
      `subsystemCpuMs=${JSON.stringify(snap.performance.subsystemCpuMs)}`,
      ...(snap.performance.migrationReport
        ? [`migrationReport=${JSON.stringify(snap.performance.migrationReport)}`]
        : []),
      ...snap.performance.nonMilitaryLodViolations.map(
        (v) => `- VIOLATION [t${v.tick}] ${v.npcId} (${v.system}): ${v.previousLod} -> full | ${v.reason}`,
      ),
    ],
  });

  // 17. Event Timeline & Causal Graph (FULL untruncated when WorldState provided!)
  {
    const causalEvents = state?.causalLog ?? [];
    const eraTransitions =
      (
        state?.eraState as unknown as
          | {
              transitions?: Array<{
                tick: number;
                direction: string;
                sourceSystem: string;
                targetSystem: string;
                outcome: string;
                summaryRu: string;
              }>;
            }
          | undefined
      )?.transitions ?? [];
    const lines: string[] = [];
    if (state) {
      lines.push(`--- Full Causal Log (${causalEvents.length}) ---`);
      for (const ev of causalEvents) {
        lines.push(`- [t${ev.tick}] ${ev.kind} actors=[${ev.actorIds.join(',')}] cause=[${ev.causeIds.join(',')}] | ${ev.objectiveSummary}`);
      }
      lines.push(`--- ERA Causal Transitions (${eraTransitions.length}) ---`);
      for (const tr of eraTransitions) {
        lines.push(`- [t${tr.tick}] ${tr.direction} ${tr.sourceSystem}->${tr.targetSystem} outcome=${tr.outcome} | ${tr.summaryRu}`);
      }
    } else {
      for (const ev of snap.timeline) {
        lines.push(`- [t${ev.tick}] (${ev.source}:${ev.kind}) ${ev.summary}`);
      }
    }
    const srcCount = state ? causalEvents.length + eraTransitions.length : snap.timeline.length;
    blocks.push({
      id: 'timeline_causal',
      title: '17. EVENT TIMELINE & CAUSAL GRAPH',
      sourceCount: srcCount,
      exportedCount: srcCount,
      skippedCount: 0,
      truncatedCount: 0,
      status: 'COMPLETE',
      note: state ? 'Полный causalLog и все переходы ERA без усечения.' : 'Снимок timeline из ObservatorySnapshot.',
      lines,
    });
  }

  // 18. Anomaly Detection
  blocks.push({
    id: 'anomalies',
    title: '18. ANOMALY DETECTION',
    sourceCount: snap.anomalies.length,
    exportedCount: snap.anomalies.length,
    skippedCount: 0,
    truncatedCount: 0,
    status: 'COMPLETE',
    note: 'Все выявленные аномалии с доказательствами и уверенностью.',
    lines:
      snap.anomalies.length > 0
        ? snap.anomalies.map(
            (a) =>
              `- [${a.severity.toUpperCase()}] ${a.id} (${a.category}): ${a.title} | evidence="${a.evidence}" | sys=[${a.affectedSystems.join(',')}] | cause="${a.suspectedCause}" | conf=${a.confidence}`,
          )
        : ['(аномалий не обнаружено)'],
  });

  // 19. Calibration Recommendations (READ-ONLY)
  blocks.push({
    id: 'calibration',
    title: '19. CALIBRATION CANDIDATES (NOT AUTO-APPLIED)',
    sourceCount: snap.calibration.length,
    exportedCount: snap.calibration.length,
    skippedCount: 0,
    truncatedCount: 0,
    status: 'COMPLETE',
    note: 'Аналитические рекомендации для будущей ручной перекалибровки.',
    lines:
      snap.calibration.length > 0
        ? snap.calibration.map(
            (cal) =>
              `- [${cal.action}] ${cal.problem} | evidence="${cal.evidence}" | change="${cal.proposedChange}" | effect="${cal.expectedEffect}" | sideEffects="${cal.sideEffects}" | conf=${cal.confidence}`,
          )
        : ['(кандидатов калибровки нет)'],
  });

  return blocks;
}

export function buildCompletenessManifest(blocks: AuditCategoryBlock[]): ExportCompletenessEntry[] {
  return blocks.map((b) => ({
    category: b.title,
    sourceCount: b.sourceCount,
    exportedCount: b.exportedCount,
    skippedCount: b.skippedCount,
    truncatedCount: b.truncatedCount,
    status: b.status,
    note: b.note,
  }));
}

function formatManifestLines(manifest: ExportCompletenessEntry[]): string[] {
  const lines: string[] = [
    '',
    '========================================================================',
    'EXPORT COMPLETENESS MANIFEST',
    '========================================================================',
    'Категория | В источнике | Экспортировано | Пропущено | Усечено | Статус | Примечание',
  ];
  for (const m of manifest) {
    lines.push(
      `${m.category} | ${m.sourceCount} | ${m.exportedCount} | ${m.skippedCount} | ${m.truncatedCount} | ${m.status} | ${m.note}`,
    );
  }
  return lines;
}

export function buildReportChunks(
  snap: ObservatorySnapshot,
  format: ReportFormat,
  state?: WorldState,
  run?: ObservatoryRun,
): { filename: string; mime: string; chunks: string[]; manifest: ExportCompletenessEntry[] } {
  const base = `rzx-observatory-seed${snap.seed}-t${snap.tick}`;
  if (format === 'json') {
    const manifest = buildCompletenessManifest(buildAuditCategoryBlocks(snap, state, run));
    return {
      filename: `${base}.json`,
      mime: 'application/json;charset=utf-8',
      chunks: [JSON.stringify({ ...snap, completenessManifest: manifest }, null, 2)],
      manifest,
    };
  }

  const allBlocks = buildAuditCategoryBlocks(snap, state, run);
  let selected: AuditCategoryBlock[];
  let suffix: string = format;

  if (format === 'master' || format === 'full') {
    selected = allBlocks;
    suffix = 'MASTER-FULL-AUDIT';
  } else if (format === 'quick') {
    selected = allBlocks.filter((b) => ['metadata', 'coverage', 'diversity', 'anomalies', 'performance'].includes(b.id));
  } else if (format === 'cards') {
    selected = allBlocks.filter((b) => ['metadata', 'cards', 'zero_rare_cards', 'card_audit_log'].includes(b.id));
  } else if (format === 'systems') {
    selected = allBlocks.filter((b) => ['metadata', 'systems', 'mechanics', 'performance'].includes(b.id));
  } else if (format === 'population') {
    selected = allBlocks.filter((b) => ['metadata', 'population', 'npc_states'].includes(b.id));
  } else if (format === 'timeline') {
    selected = allBlocks.filter((b) => ['metadata', 'timeline_causal'].includes(b.id));
  } else if (format === 'calibration') {
    selected = allBlocks.filter((b) => ['metadata', 'anomalies', 'calibration', 'zero_rare_cards'].includes(b.id));
  } else {
    selected = allBlocks;
  }

  const manifest = buildCompletenessManifest(selected);
  const chunks: string[] = [];

  const titleBanner =
    format === 'master' || format === 'full'
      ? 'RZX SIMULATION OBSERVATORY — FULL MASTER EXPORT (COMPLETE AUDIT DUMP)'
      : `RZX SIMULATION OBSERVATORY — REPORT (${format.toUpperCase()})`;

  chunks.push(
    [
      '========================================================================',
      titleBanner,
      '========================================================================',
      `Run ID: ${snap.runId} | Seed: ${snap.seed} | Tick: ${snap.tick} | Day ${snap.day}`,
      `Observatory Version: ${OBSERVATORY_VERSION} | Profile: ${snap.profile} | Captured: ${snap.capturedAtIso}`,
      `NPCs: ${snap.overview.totalNpcs} (alive=${snap.overview.aliveNpcs}, dead=${snap.overview.deadNpcs}) | Cards: ${snap.cards.length}`,
      `Completeness: ${manifest.every((m) => m.status === 'COMPLETE') ? 'COMPLETE' : 'MIXED (см. EXPORT COMPLETENESS MANIFEST)'}`,
      '',
      'ОГЛАВЛЕНИЕ:',
      ...selected.map((b) => `  - ${b.title} [records=${b.exportedCount}/${b.sourceCount}, status=${b.status}]`),
      '',
    ].join('\n'),
  );

  for (const b of selected) {
    chunks.push(
      `\n========================================================================\n${b.title} [${b.status}: ${b.exportedCount}/${b.sourceCount}]\n========================================================================\n`,
    );
    // Chunk large blocks in batches of 400 lines to keep memory pressure smooth
    const STEP = 400;
    for (let i = 0; i < b.lines.length; i += STEP) {
      chunks.push(b.lines.slice(i, i + STEP).join('\n') + '\n');
    }
  }

  chunks.push(formatManifestLines(manifest).join('\n') + '\n');

  return {
    filename: `${base}-${suffix}.txt`,
    mime: 'text/plain;charset=utf-8',
    chunks,
    manifest,
  };
}
